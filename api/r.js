/* Короткие ссылки: пробная заготовка — какие сведения о месте знает хостинг. Базы и секретов не касается. */
module.exports = (req, res) => {
  const o = {}; for (const k of Object.keys(req.headers)) if (/^x-vercel-ip-|^x-real-ip$|^x-forwarded-for$/.test(k)) o[k] = /country|region|city/.test(k) ? req.headers[k] : 'есть';
  res.setHeader('Cache-Control', 'no-store'); res.status(200).json({ code: req.query.c || '', geo: o });
};
