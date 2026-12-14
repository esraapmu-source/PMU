import { readBinding } from "../bindings";
import { testAuthEnabled } from "../auth/identity";

export async function verifyTurnstile(
	env: Env,
	token: string | undefined,
	ip: string | null,
): Promise<boolean> {
	if (testAuthEnabled(env) && token === "XXXX.DUMMY.TOKEN") {
		return true;
	}
	const secret = readBinding(env, "TURNSTILE_SECRET_KEY");
	// No Turnstile configured yet — allow booking rather than hard-failing clients.
	if (!secret) {
		return true;
	}
	if (!token || token === "XXXX.DUMMY.TOKEN") return false;
	const body = new URLSearchParams({
		secret,
		response: token,
	});
	if (ip) body.set("remoteip", ip);
	const response = await fetch(
		"https://challenges.cloudflare.com/turnstile/v0/siteverify",
		{ method: "POST", body },
	);
	if (!response.ok) return false;
	const json = (await response.json()) as { success?: boolean };
	return json.success === true;
}
