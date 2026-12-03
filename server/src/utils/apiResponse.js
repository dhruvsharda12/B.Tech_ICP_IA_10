export const sendSuccess = (res, data, message, statusCode = 200) =>
  res.status(statusCode).json({
    success: true,
    data,
    ...(message ? { message } : {})
  });
