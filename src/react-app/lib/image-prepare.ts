function loadImage(file: File): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const image = new Image();
		image.onload = () => {
			URL.revokeObjectURL(url);
			resolve(image);
		};
		image.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error("image_load_failed"));
		};
		image.src = url;
	});
}

function canvasToBlob(
	canvas: HTMLCanvasElement,
	type: string,
	quality: number,
): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (!blob) reject(new Error("encode_failed"));
				else resolve(blob);
			},
			type,
			quality,
		);
	});
}

export async function prepareImage(file: File): Promise<{
	file: File;
	thumb: File;
	width: number;
	height: number;
}> {
	const image = await loadImage(file);
	const maxEdge = 1600;
	const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
	const width = Math.max(1, Math.round(image.width * scale));
	const height = Math.max(1, Math.round(image.height * scale));
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("canvas");
	ctx.drawImage(image, 0, 0, width, height);
	const mainBlob = await canvasToBlob(canvas, "image/webp", 0.82);

	const thumbScale = Math.min(1, 400 / Math.max(width, height));
	const thumb = document.createElement("canvas");
	thumb.width = Math.max(1, Math.round(width * thumbScale));
	thumb.height = Math.max(1, Math.round(height * thumbScale));
	const tctx = thumb.getContext("2d");
	if (!tctx) throw new Error("canvas");
	tctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
	const thumbBlob = await canvasToBlob(thumb, "image/webp", 0.75);

	return {
		file: new File([mainBlob], "image.webp", { type: "image/webp" }),
		thumb: new File([thumbBlob], "image-thumb.webp", { type: "image/webp" }),
		width,
		height,
	};
}
