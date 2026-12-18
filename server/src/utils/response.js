const sendOk = (res, data, status = 200) => res.status(status).json({ success: true, data });

const sendPage = (res, items, meta) =>
  res.status(200).json({ success: true, data: items, meta });

module.exports = { sendOk, sendPage };
