import { cva } from "class-variance-authority";

export const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne/70 disabled:pointer-events-none disabled:opacity-50",
	{
		variants: {
			variant: {
				default: "bg-deep-brown text-ivory hover:bg-deep-brown/88",
				gold: "bg-champagne/90 text-deep-brown hover:bg-champagne",
				outline:
					"border border-nude bg-white/40 text-deep-brown hover:bg-nude/35",
				ghost: "text-deep-brown hover:bg-nude/40",
			},
			size: {
				default: "h-11 px-5",
				sm: "h-9 px-4 text-xs",
				lg: "h-12 px-7",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);
