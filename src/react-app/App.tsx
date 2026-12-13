import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AdminLayout } from "@/components/layout/admin-layout";
import { PublicLayout } from "@/components/layout/public-layout";
import { useDocumentDirection } from "@/hooks/use-document-direction";
import { ADMIN_NAV } from "@/lib/admin-nav";
import { AdminCmsPage } from "@/pages/admin-cms-page";
import {
	AdminCalendarPage,
	AdminCustomerDetailPage,
	AdminGenericJsonPage,
	AdminImportPage,
	AdminPassportPage,
	AdminReportsPage,
	AdminUsagePage,
	BeforeAfterPage,
} from "@/pages/admin-ops-pages";
import { AdminOverviewPage, AdminPlaceholderPage } from "@/pages/admin-pages";
import { BookWizardPage } from "@/pages/book-wizard-page";
import { ManageBookingPage } from "@/pages/manage-booking-page";
import {
	CmsPage,
	ContactPage,
	HomePage,
	SearchPage,
	ServiceDetailPage,
	ServicesPage,
} from "@/pages/public-pages";

function AppRoutes() {
	useDocumentDirection();

	return (
		<Routes>
			<Route element={<PublicLayout />}>
				<Route index element={<HomePage />} />
				<Route path="services" element={<ServicesPage />} />
				<Route path="services/:slug" element={<ServiceDetailPage />} />
				<Route
					path="gallery"
					element={
						<CmsPage
							slug="gallery"
							fallbackTitle="Gallery"
							fallbackBody="No owner-approved marketing photographs yet."
						/>
					}
				/>
				<Route
					path="about"
					element={
						<CmsPage slug="about" fallbackTitle="About" fallbackBody="" />
					}
				/>
				<Route path="book" element={<BookWizardPage />} />
				<Route
					path="reviews"
					element={
						<CmsPage
							slug="reviews"
							fallbackTitle="Reviews"
							fallbackBody="No approved reviews to display."
						/>
					}
				/>
				<Route
					path="faq"
					element={<CmsPage slug="faq" fallbackTitle="FAQ" fallbackBody="" />}
				/>
				<Route path="contact" element={<ContactPage />} />
				<Route path="search" element={<SearchPage />} />
				<Route
					path="privacy"
					element={
						<CmsPage slug="privacy" fallbackTitle="Privacy" fallbackBody="" />
					}
				/>
				<Route
					path="booking-policy"
					element={
						<CmsPage
							slug="booking-policy"
							fallbackTitle="Booking policy"
							fallbackBody=""
						/>
					}
				/>
				<Route path="booking/manage" element={<ManageBookingPage />} />
			</Route>
			<Route path="admin" element={<AdminLayout />}>
				<Route index element={<AdminOverviewPage />} />
				<Route path="cms" element={<AdminCmsPage />} />
				<Route path="calendar" element={<AdminCalendarPage />} />
				<Route path="passport" element={<AdminPassportPage />} />
				<Route path="customers/:id" element={<AdminCustomerDetailPage />} />
				<Route path="customers" element={<AdminPassportPage />} />
				<Route path="reports" element={<AdminReportsPage />} />
				<Route path="payments" element={<AdminReportsPage />} />
				<Route path="import" element={<AdminImportPage />} />
				<Route path="storage" element={<AdminUsagePage />} />
				<Route path="photos" element={<BeforeAfterPage />} />
				<Route
					path="waitlist"
					element={<AdminGenericJsonPage path="/api/admin/waitlist" titleKey="admin.waitlist" />}
				/>
				<Route
					path="follow-ups"
					element={
						<AdminGenericJsonPage path="/api/admin/follow-ups" titleKey="admin.followups" />
					}
				/>
				<Route
					path="inventory"
					element={<AdminGenericJsonPage path="/api/admin/inventory" titleKey="admin.inventory" />}
				/>
				<Route
					path="promotions"
					element={
						<AdminGenericJsonPage path="/api/admin/promotions" titleKey="admin.promotions" />
					}
				/>
				<Route
					path="notifications"
					element={
						<AdminGenericJsonPage
							path="/api/admin/notifications"
							titleKey="admin.notifications"
						/>
					}
				/>
				{ADMIN_NAV.filter(
					(item) =>
						item.to !== "/admin" &&
						![
							"/admin/cms",
							"/admin/calendar",
							"/admin/passport",
							"/admin/customers",
							"/admin/reports",
							"/admin/payments",
							"/admin/import",
							"/admin/storage",
							"/admin/photos",
							"/admin/waitlist",
							"/admin/follow-ups",
							"/admin/inventory",
							"/admin/promotions",
							"/admin/notifications",
						].includes(item.to),
				).map((item) => (
					<Route
						key={item.to}
						path={item.to.replace("/admin/", "")}
						element={<AdminPlaceholderPage titleKey={item.key} />}
					/>
				))}
			</Route>
			<Route path="*" element={<Navigate to="/" replace />} />
		</Routes>
	);
}

export default function App() {
	return (
		<BrowserRouter>
			<AppRoutes />
		</BrowserRouter>
	);
}
