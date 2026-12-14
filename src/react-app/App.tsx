import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AdminLayout } from "@/components/layout/admin-layout";
import { PublicLayout } from "@/components/layout/public-layout";
import { useDocumentDirection } from "@/hooks/use-document-direction";
import { AdminCmsPage } from "@/pages/admin-cms-page";
import { AdminFinancePage, AdminTreatmentsPage } from "@/pages/admin-combined-pages";
import {
	AdminAppointmentsControlPage,
	AdminAuditControlPage,
	AdminCalendarControlPage,
	AdminDashboardPage,
	AdminFollowUpsPage,
	AdminInventoryControlPage,
	AdminNotificationsPage,
	AdminPromotionsControlPage,
	AdminRecipesPage,
	AdminReportsCashPage,
	AdminSettingsControlPage,
	AdminWaitlistPage,
} from "@/pages/admin-control-hub";
import {
	AdminBackupPage,
	AdminServicesPage,
} from "@/pages/admin-hub-pages";
import {
	AdminCustomerDetailPage,
	AdminPassportPage,
	AdminUsagePage,
	BeforeAfterPage,
} from "@/pages/admin-ops-pages";
import { BookWizardPage } from "@/pages/book-wizard-page";
import { ClientPortalPage } from "@/pages/client-portal-page";
import { ManageBookingPage } from "@/pages/manage-booking-page";
import {
	CmsPage,
	GalleryPage,
	HomePage,
	ReviewsPage,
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
				<Route path="gallery" element={<GalleryPage />} />
				<Route
					path="about"
					element={<CmsPage slug="about" fallbackTitle="About" fallbackBody="" />}
				/>
				<Route path="book" element={<BookWizardPage />} />
				<Route path="my-booking" element={<ClientPortalPage />} />
				<Route path="search" element={<Navigate to="/my-booking" replace />} />
				<Route path="reviews" element={<ReviewsPage />} />
				<Route path="faq" element={<CmsPage slug="faq" fallbackTitle="FAQ" fallbackBody="" />} />
				<Route path="contact" element={<Navigate to="/" replace />} />
				<Route
					path="privacy"
					element={<CmsPage slug="privacy" fallbackTitle="Privacy" fallbackBody="" />}
				/>
				<Route
					path="booking-policy"
					element={
						<CmsPage slug="booking-policy" fallbackTitle="Booking policy" fallbackBody="" />
					}
				/>
				<Route path="booking/manage" element={<ManageBookingPage />} />
			</Route>
			<Route path="admin" element={<AdminLayout />}>
				<Route index element={<AdminDashboardPage />} />
				<Route path="cms" element={<AdminCmsPage />} />
				<Route path="calendar" element={<AdminCalendarControlPage />} />
				<Route path="appointments" element={<AdminAppointmentsControlPage />} />
				<Route path="passport" element={<Navigate to="/admin/customers" replace />} />
				<Route path="customers/:id" element={<AdminCustomerDetailPage />} />
				<Route path="customers" element={<AdminPassportPage />} />
				<Route path="plans" element={<Navigate to="/admin/treatments" replace />} />
				<Route path="sessions" element={<Navigate to="/admin/treatments" replace />} />
				<Route path="treatments" element={<AdminTreatmentsPage />} />
				<Route path="photos" element={<BeforeAfterPage />} />
				<Route path="services" element={<AdminServicesPage mode="services" />} />
				<Route path="prices" element={<Navigate to="/admin/services" replace />} />
				<Route path="recipes" element={<AdminRecipesPage />} />
				<Route path="promotions" element={<AdminPromotionsControlPage />} />
				<Route path="follow-ups" element={<AdminFollowUpsPage />} />
				<Route path="waitlist" element={<AdminWaitlistPage />} />
				<Route path="finance" element={<AdminFinancePage />} />
				<Route path="payments" element={<Navigate to="/admin/finance" replace />} />
				<Route path="expenses" element={<Navigate to="/admin/finance" replace />} />
				<Route path="reports" element={<AdminReportsCashPage />} />
				<Route path="inventory" element={<AdminInventoryControlPage />} />
				<Route path="notifications" element={<AdminNotificationsPage />} />
				<Route path="import" element={<Navigate to="/admin/customers" replace />} />
				<Route path="storage" element={<AdminUsagePage />} />
				<Route path="audit" element={<AdminAuditControlPage />} />
				<Route path="settings" element={<AdminSettingsControlPage />} />
				<Route path="backup" element={<AdminBackupPage />} />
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
