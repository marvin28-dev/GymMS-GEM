// Draw durable identification only. Plan and expiry are shown on screen.
export async function downloadMemberCard(card) {
  const canvas = document.createElement('canvas');
  canvas.width = 1020;
  canvas.height = 648;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const image = async src => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    await img.decode();
    return img;
  };
  const qr = await image(card.image);
  ctx.drawImage(qr, 496, 68);
  if (card.photo) {
    const photo = await image(card.photo);
    const side = Math.min(photo.width, photo.height);
    ctx.drawImage(photo, (photo.width - side)/2, (photo.height - side)/2, side, side, 143, 50, 220, 220);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#16161f';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(card.gym, 253, 338, 445);
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(card.name, 253, 416, 445);
  ctx.font = '36px monospace';
  ctx.fillText(card.memberCode, 253, 500, 445);
  const link = document.createElement('a');
  link.download = card.memberCode + '.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}
