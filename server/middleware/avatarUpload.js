const multer = require('multer');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 512 * 1024, files: 1 } });

/** Confirms the real file type from its first bytes (not just the filename / MIME header). */
function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

module.exports = (req, res, next) =>
  upload.single('avatar')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 512 KB).' : 'Upload one image in the "avatar" field.' });
    }
    if (!req.file) return res.status(400).json({ message: 'Please choose an image.' });
    const mime = sniff(req.file.buffer);
    if (!mime) return res.status(400).json({ message: 'Only JPG, PNG or WebP images are allowed.' });
    req.file.detectedMime = mime;
    next();
  });
