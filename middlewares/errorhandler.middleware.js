const errorhandle = (err, req, res, next) => {
  const code = err.statusCode || 500;

  res.status(code).json({
    status: code,
    message: `${err.message}` || "server down",
    data: null,
  });
};

export default errorhandle;
