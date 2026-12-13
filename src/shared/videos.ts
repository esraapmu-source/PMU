export type StudioVideo = {
	src: string;
	topic: "brows" | "lips";
	titleAr: string;
	titleEn: string;
	captionAr: string;
	captionEn: string;
};

/** Owner Q&A — frequent inquiries about brows and lips. */
export const OWNER_VIDEOS: readonly StudioVideo[] = [
	{
		src: "/videos/micro-02.mp4",
		topic: "brows",
		titleAr: "بتفكري تعملي مايكروبليدنج؟",
		titleEn: "Thinking about microblading?",
		captionAr:
			"إسراء ماهر تجيب عن الحواجب: لمن تناسب التقنية، وكيف يُرسم الشكل، وكيف تبقى النتيجة طبيعية.",
		captionEn:
			"Israa Maher answers the most common brow questions — who microblading suits, how the shape is mapped, and how natural the finish can look.",
	},
	{
		src: "/videos/micro-01.mp4",
		topic: "lips",
		titleAr: "بتفكري في توريد الشفايف؟",
		titleEn: "Thinking about lip blush?",
		captionAr:
			"إسراء ماهر تجيب عن أكثر الأسئلة شيوعًا حول لون الشفاه، الجلسة، وما تتوقعينه أثناء الالتئام.",
		captionEn:
			"Israa Maher answers the questions clients ask most about lip colour, the session, and what to expect as it settles.",
	},
] as const;
