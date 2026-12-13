export type StaffRecord = {
	id: string;
	clerkUserId: string;
	roleSlug: "owner" | "staff";
	isActive: boolean;
	isSystemOwner: boolean;
	email: string;
};

export type AccessDecision =
	| { type: "unauthenticated" }
	| { type: "allow"; staff: StaffRecord }
	| { type: "bootstrap-owner" }
	| { type: "forbidden"; reason: "not_owner" | "inactive" | "unknown_user" };

export function decideStaffAccess(input: {
	clerkUserId: string | null | undefined;
	ownerClerkUserId: string | undefined;
	existing: StaffRecord | null;
}): AccessDecision {
	if (!input.clerkUserId) {
		return { type: "unauthenticated" };
	}

	if (input.existing) {
		if (!input.existing.isActive) {
			return { type: "forbidden", reason: "inactive" };
		}
		if (input.existing.roleSlug === "owner" && input.existing.isSystemOwner) {
			return { type: "allow", staff: input.existing };
		}
		return { type: "forbidden", reason: "not_owner" };
	}

	if (
		input.ownerClerkUserId &&
		input.clerkUserId === input.ownerClerkUserId
	) {
		return { type: "bootstrap-owner" };
	}

	return { type: "forbidden", reason: "unknown_user" };
}

export function isOwnerDecision(decision: AccessDecision): boolean {
	return (
		(decision.type === "allow" && decision.staff.roleSlug === "owner") ||
		decision.type === "bootstrap-owner"
	);
}
