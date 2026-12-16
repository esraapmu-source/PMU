import { and, asc, desc, eq, gt, inArray, or } from "drizzle-orm";
import {
	convertQuantity,
	fifoCostPiasters,
	marginPiasters,
} from "../../shared/recipe-cost";
import type { AppDatabase } from "../db/client";
import {
	appointments,
	inventoryItems,
	inventoryLots,
	inventoryMovements,
	inventoryPriceHistory,
	expenses,
	payments,
	services,
	settings,
} from "../db/schema";

export function asNumber(value: string | number | null | undefined): number {
	if (value == null || value === "") return 0;
	return Number(value);
}

export function qtyText(value: number): string {
	return value.toFixed(3);
}

export function cairoToday(): string {
	return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
}

type RecipeItem = {
	sku: string;
	name: string;
	quantity: number;
	unit?: string;
};

export type RecipeMap = Record<string, { items: RecipeItem[] }>;

async function lotsFor(db: AppDatabase, itemId: string) {
	return db
		.select()
		.from(inventoryLots)
		.where(and(eq(inventoryLots.itemId, itemId), gt(inventoryLots.quantityRemaining, "0")))
		.orderBy(asc(inventoryLots.receivedAt), asc(inventoryLots.id));
}

export async function recordPrice(db: AppDatabase, itemId: string, unitCostPiasters: number) {
	await db.insert(inventoryPriceHistory).values({ itemId, unitCostPiasters });
}

export async function addLot(
	db: AppDatabase,
	item: { id: string; sku: string },
	quantity: number,
	unitCostPiasters: number,
	staffId: string,
	reason: string,
	recordPurchase: boolean,
	totalCostPiasters?: number,
) {
	if (quantity <= 0) return null;
	const [lot] = await db
		.insert(inventoryLots)
		.values({
			itemId: item.id,
			quantityRemaining: qtyText(quantity),
			unitCostPiasters,
		})
		.returning();
	await db
		.update(inventoryItems)
		.set({
			quantityOnHand: qtyText(
				asNumber(
					(
						await db
							.select({ quantityOnHand: inventoryItems.quantityOnHand })
							.from(inventoryItems)
							.where(eq(inventoryItems.id, item.id))
							.limit(1)
					)[0]?.quantityOnHand,
				) + quantity,
			),
			updatedAt: new Date(),
		})
		.where(eq(inventoryItems.id, item.id));
	const costPiasters = totalCostPiasters ?? Math.round(quantity * unitCostPiasters);
	let expenseId: string | null = null;
	if (recordPurchase && costPiasters > 0) {
		const [expense] = await db
			.insert(expenses)
			.values({
				amountPiasters: costPiasters,
				category: "supplies",
				incurredOn: cairoToday(),
				notes: `Inventory purchase ${item.sku}`,
				createdByUserId: staffId,
			})
			.returning();
		expenseId = expense.id;
	}
	const [movement] = await db
		.insert(inventoryMovements)
		.values({
			itemId: item.id,
			quantityDelta: qtyText(quantity),
			reason,
			costPiasters,
			lotId: lot.id,
			expenseId,
			createdByUserId: staffId,
		})
		.returning();
	return { lotId: lot.id, movementId: movement.id, expenseId, stockQuantity: quantity, costPiasters };
}

export async function reverseRestock(db: AppDatabase, movementId: string, staffId: string) {
	const [movement] = await db
		.select()
		.from(inventoryMovements)
		.where(eq(inventoryMovements.id, movementId))
		.limit(1);
	if (!movement || movement.reversedAt) return { error: "not_found" as const };
	if (movement.reason !== "restock" && movement.reason !== "bulk restock") {
		return { error: "not_reversible" as const };
	}
	const quantity = asNumber(movement.quantityDelta);
	if (quantity <= 0) return { error: "not_reversible" as const };
	const [item] = await db
		.select()
		.from(inventoryItems)
		.where(eq(inventoryItems.id, movement.itemId))
		.limit(1);
	if (!item) return { error: "not_found" as const };
	const lot = movement.lotId
		? (
				await db.select().from(inventoryLots).where(eq(inventoryLots.id, movement.lotId)).limit(1)
			)[0]
		: (
				await db
					.select()
					.from(inventoryLots)
					.where(eq(inventoryLots.itemId, movement.itemId))
					.orderBy(asc(inventoryLots.receivedAt))
			).find(
				(row) =>
					Math.abs(asNumber(row.quantityRemaining) - quantity) < 0.0005 &&
					(movement.costPiasters == null ||
						Math.round(quantity * row.unitCostPiasters) === movement.costPiasters ||
						row.unitCostPiasters === Math.round((movement.costPiasters ?? 0) / quantity)),
			);
	if (!lot || asNumber(lot.quantityRemaining) + 0.0005 < quantity) {
		return { error: "stock_already_used" as const };
	}
	if (asNumber(item.quantityOnHand) + 0.0005 < quantity) {
		return { error: "stock_already_used" as const };
	}
	await db
		.update(inventoryLots)
		.set({ quantityRemaining: qtyText(asNumber(lot.quantityRemaining) - quantity) })
		.where(eq(inventoryLots.id, lot.id));
	await db
		.update(inventoryItems)
		.set({
			quantityOnHand: qtyText(asNumber(item.quantityOnHand) - quantity),
			updatedAt: new Date(),
		})
		.where(eq(inventoryItems.id, item.id));
	if (movement.expenseId) {
		await db.delete(expenses).where(eq(expenses.id, movement.expenseId));
	} else if (movement.costPiasters) {
		const incurredOn = movement.createdAt.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
		const [expense] = await db
			.select({ id: expenses.id })
			.from(expenses)
			.where(
				and(
					eq(expenses.notes, `Inventory purchase ${item.sku}`),
					eq(expenses.amountPiasters, movement.costPiasters),
					eq(expenses.incurredOn, incurredOn),
				),
			)
			.limit(1);
		if (expense) await db.delete(expenses).where(eq(expenses.id, expense.id));
	}
	await db
		.update(inventoryMovements)
		.set({ reversedAt: new Date(), updatedAt: new Date() })
		.where(eq(inventoryMovements.id, movement.id));
	await db.insert(inventoryMovements).values({
		itemId: item.id,
		quantityDelta: qtyText(-quantity),
		reason: "restock reverse",
		costPiasters: movement.costPiasters,
		lotId: lot.id,
		createdByUserId: staffId,
	});
	return { ok: true as const, itemId: item.id, quantity };
}

export async function consumeStock(
	db: AppDatabase,
	itemId: string,
	quantity: number,
	staffId: string | null,
	reason: string,
	appointmentId?: string,
): Promise<number> {
	if (quantity <= 0) return 0;
	const [item] = await db.select().from(inventoryItems).where(eq(inventoryItems.id, itemId)).limit(1);
	if (!item) return 0;
	const onHand = asNumber(item.quantityOnHand);
	const takeTotal = Math.min(quantity, onHand);
	if (takeTotal <= 0) return 0;
	const lots = await lotsFor(db, itemId);
	let remaining = takeTotal;
	let cost = 0;
	for (const lot of lots) {
		if (remaining <= 0) break;
		const available = asNumber(lot.quantityRemaining);
		const take = Math.min(available, remaining);
		if (take <= 0) continue;
		cost += take * lot.unitCostPiasters;
		await db
			.update(inventoryLots)
			.set({ quantityRemaining: qtyText(available - take) })
			.where(eq(inventoryLots.id, lot.id));
		remaining -= take;
	}
	if (remaining > 0) {
		cost += remaining * (item.unitCostPiasters ?? 0);
	}
	const costPiasters = Math.round(cost);
	await db
		.update(inventoryItems)
		.set({
			quantityOnHand: qtyText(onHand - takeTotal),
			updatedAt: new Date(),
		})
		.where(eq(inventoryItems.id, itemId));
	await db.insert(inventoryMovements).values({
		itemId,
		quantityDelta: qtyText(-takeTotal),
		reason,
		costPiasters,
		appointmentId: appointmentId ?? null,
		createdByUserId: staffId,
	});
	return costPiasters;
}

export async function setCurrentPrice(
	db: AppDatabase,
	itemId: string,
	unitCostPiasters: number,
) {
	await db
		.update(inventoryItems)
		.set({ unitCostPiasters, updatedAt: new Date() })
		.where(eq(inventoryItems.id, itemId));
	await recordPrice(db, itemId, unitCostPiasters);
}

export async function inventorySnapshot(db: AppDatabase) {
	const items = await db.select().from(inventoryItems).orderBy(asc(inventoryItems.name));
	const lots = await db.select().from(inventoryLots).orderBy(asc(inventoryLots.receivedAt));
	const history = await db
		.select()
		.from(inventoryPriceHistory)
		.orderBy(asc(inventoryPriceHistory.effectiveAt));
	const mapped = items.map((item) => {
		const itemLots = lots
			.filter((lot) => lot.itemId === item.id && asNumber(lot.quantityRemaining) > 0)
			.map((lot) => ({
				id: lot.id,
				quantityRemaining: asNumber(lot.quantityRemaining),
				unitCostPiasters: lot.unitCostPiasters,
				receivedAt: lot.receivedAt,
			}));
		const stockValuePiasters = itemLots.reduce(
			(sum, lot) => sum + Math.round(lot.quantityRemaining * lot.unitCostPiasters),
			0,
		);
		return {
			...item,
			quantityOnHand: asNumber(item.quantityOnHand),
			reorderLevel: asNumber(item.reorderLevel),
			contentPerPurchase: asNumber(item.contentPerPurchase) || 1,
			purchaseUnitCostPiasters:
				item.unitCostPiasters == null
					? null
					: Math.round(item.unitCostPiasters * (asNumber(item.contentPerPurchase) || 1)),
			stockValuePiasters,
			lots: itemLots,
			priceHistory: history
				.filter((row) => row.itemId === item.id)
				.map((row) => ({
					unitCostPiasters: row.unitCostPiasters,
					effectiveAt: row.effectiveAt,
				})),
		};
	});
	const receiptRows = await db
		.select({
			id: inventoryMovements.id,
			itemId: inventoryMovements.itemId,
			quantityDelta: inventoryMovements.quantityDelta,
			costPiasters: inventoryMovements.costPiasters,
			reason: inventoryMovements.reason,
			invoiceKey: inventoryMovements.invoiceKey,
			reversedAt: inventoryMovements.reversedAt,
			createdAt: inventoryMovements.createdAt,
			sku: inventoryItems.sku,
			name: inventoryItems.name,
			purchaseUnit: inventoryItems.purchaseUnit,
			contentPerPurchase: inventoryItems.contentPerPurchase,
		})
		.from(inventoryMovements)
		.innerJoin(inventoryItems, eq(inventoryMovements.itemId, inventoryItems.id))
		.where(or(eq(inventoryMovements.reason, "restock"), eq(inventoryMovements.reason, "bulk restock")))
		.orderBy(desc(inventoryMovements.createdAt))
		.limit(20);
	return {
		items: mapped,
		inventoryValuePiasters: mapped.reduce((sum, item) => sum + item.stockValuePiasters, 0),
		receipts: receiptRows.map((row) => {
			const content = asNumber(row.contentPerPurchase) || 1;
			const stockQuantity = asNumber(row.quantityDelta);
			return {
				id: row.id,
				itemId: row.itemId,
				sku: row.sku,
				name: row.name,
				stockQuantity,
				purchaseQuantity: stockQuantity / content,
				purchaseUnit: row.purchaseUnit,
				costPiasters: row.costPiasters ?? 0,
				hasInvoice: Boolean(row.invoiceKey),
				reversed: Boolean(row.reversedAt),
				createdAt: row.createdAt,
			};
		}),
	};
}

export async function loadRecipeMap(db: AppDatabase): Promise<RecipeMap> {
	const rows = await db.select().from(settings).where(eq(settings.key, "service.recipes"));
	return ((rows[0]?.value as RecipeMap) ?? {}) as RecipeMap;
}

export async function costedRecipes(db: AppDatabase) {
	const map = await loadRecipeMap(db);
	const stock = await inventorySnapshot(db);
	const serviceRows = await db.select().from(services);
	const bySku = new Map(stock.items.map((item) => [item.sku, item]));
	const recipes: Record<
		string,
		{
			items: Array<
				RecipeItem & {
					lineCostPiasters: number | null;
					stockUnit: string | null;
					missing: boolean;
				}
			>;
			costPiasters: number;
			pricePiasters: number;
			marginPiasters: number;
		}
	> = {};
	for (const service of serviceRows) {
		const items = map[service.id]?.items ?? [];
		const costed = items.map((line) => {
			const material = bySku.get(line.sku);
			const unit = line.unit || material?.unit || "pcs";
			if (!material) {
				return { ...line, unit, lineCostPiasters: null, stockUnit: null, missing: true };
			}
			const converted = convertQuantity(line.quantity, unit, material.unit);
			if (converted == null) {
				return {
					...line,
					unit,
					lineCostPiasters: null,
					stockUnit: material.unit,
					missing: true,
				};
			}
			const lineCostPiasters = fifoCostPiasters(
				material.lots.map((lot) => ({
					quantity: lot.quantityRemaining,
					unitCostPiasters: lot.unitCostPiasters,
				})),
				converted,
				material.unitCostPiasters ?? 0,
			);
			return {
				...line,
				name: line.name || material.name,
				unit,
				lineCostPiasters,
				stockUnit: material.unit,
				missing: false,
			};
		});
		const costPiasters = costed.reduce((sum, line) => sum + (line.lineCostPiasters ?? 0), 0);
		recipes[service.id] = {
			items: costed,
			costPiasters,
			pricePiasters: service.currentPricePiasters,
			marginPiasters: marginPiasters(service.currentPricePiasters, costPiasters),
		};
	}
	return recipes;
}

export async function consumeRecipeIfVisitSettled(
	db: AppDatabase,
	appointmentId: string,
	staffId: string,
) {
	const [appointment] = await db
		.select()
		.from(appointments)
		.where(eq(appointments.id, appointmentId))
		.limit(1);
	if (!appointment || appointment.status !== "completed") return;
	if (appointment.unitPricePiasters > 0) {
		const paid = await db
			.select({ id: payments.id })
			.from(payments)
			.where(
				and(
					eq(payments.appointmentId, appointment.id),
					inArray(payments.status, ["succeeded", "imported"]),
				),
			)
			.limit(1);
		if (!paid[0]) return;
	}
	await consumeRecipeForAppointment(db, appointment, staffId);
}

export async function consumeRecipeForAppointment(
	db: AppDatabase,
	appointment: { id: string; serviceId: string },
	staffId: string,
) {
	const reason = `recipe:${appointment.id}`;
	const already = await db
		.select({ id: inventoryMovements.id })
		.from(inventoryMovements)
		.where(eq(inventoryMovements.reason, reason))
		.limit(1);
	if (already[0]) return;
	const map = await loadRecipeMap(db);
	const lines = map[appointment.serviceId]?.items ?? [];
	if (!lines.length) return;
	const items = await db.select().from(inventoryItems);
	const bySku = new Map(items.map((item) => [item.sku, item]));
	for (const line of lines) {
		const material = bySku.get(line.sku);
		if (!material) continue;
		const converted = convertQuantity(line.quantity, line.unit || material.unit, material.unit);
		if (converted == null || converted <= 0) continue;
		await consumeStock(db, material.id, converted, staffId, reason, appointment.id);
	}
}
