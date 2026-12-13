declare namespace Cloudflare {
	interface Env {
		DATABASE_URL?: string;
		DATABASE_URL_TEST?: string;
		CLERK_SECRET_KEY?: string;
		CLERK_PUBLISHABLE_KEY?: string;
		CLERK_JWT_KEY?: string;
		OWNER_CLERK_USER_ID?: string;
		RESEND_API_KEY?: string;
		APP_ENV?: string;
		ALLOW_TEST_AUTH?: string;
	}
}
