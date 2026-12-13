import { cva } from "class-variance-authority";

export const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-champagne/70 disabled:pointer-events-none disabled:opacity-50",
	{
		variants: {
			variant: {
				default: "bg-deep-brown text-ivory hover:bg-deep-brown/90",
				gold: "bg-champagne text-deep-brown hover:bg-champagne/90",
				outline:
					"border border-rose-brown/40 bg-transparent text-deep-brown hover:bg-nude/40",
				ghost: "text-deep-brown hover:bg-nude/50",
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
