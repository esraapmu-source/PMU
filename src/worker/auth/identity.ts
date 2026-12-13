import { createClerkClient } from "@clerk/backend";
import { readBinding } from "../bindings";

export type VerifiedIdentity = {
	clerkUserId: string;
	email: string | null;
};

const TEST_HEADER = "x-test-clerk-user-id";
const TEST_EMAIL_HEADER = "x-test-clerk-email";

export function testAuthEnabled(env: Env): boolean {
	return (
		readBinding(env, "APP_ENV") === "test" &&
		readBinding(env, "ALLOW_TEST_AUTH") === "true"
	);
}

export async function resolveVerifiedIdentity(
	env: Env,
	request: Request,
): Promise<VerifiedIdentity | null> {
	if (testAuthEnabled(env)) {
		const clerkUserId = request.headers.get(TEST_HEADER)?.trim();
		if (clerkUserId) {
			return {
				clerkUserId,
				email: request.headers.get(TEST_EMAIL_HEADER),
			};
		}
	}

	const secretKey = readBinding(env, "CLERK_SECRET_KEY");
	const publishableKey = readBinding(env, "CLERK_PUBLISHABLE_KEY");
	if (!secretKey || !publishableKey) {
		return null;
	}

	const clerk = createClerkClient({ secretKey, publishableKey });
	const state = await clerk.authenticateRequest(request);
	if (!state.isAuthenticated) {
		return null;
	}

	const auth = state.toAuth();
	if (!auth || !("userId" in auth) || !auth.userId) {
		return null;
	}

	return { clerkUserId: auth.userId, email: null };
}

export async function loadClerkVerifiedEmail(
	env: Env,
	clerkUserId: string,
): Promise<string | null> {
	const secretKey = readBinding(env, "CLERK_SECRET_KEY");
	if (!secretKey) {
		return null;
	}
	const clerk = createClerkClient({ secretKey });
	const user = await clerk.users.getUser(clerkUserId);
	const primary = user.emailAddresses.find(
		(item) => item.id === user.primaryEmailAddressId,
	);
	if (!primary?.emailAddress || primary.verification?.status !== "verified") {
		return null;
	}
	return primary.emailAddress;
}
