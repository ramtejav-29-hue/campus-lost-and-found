const { AppError } = require('./errors');

function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'AUTHENTICATION_REQUIRED', 'Sign in to continue.'));
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource.'));
    }
    next();
  };
}

module.exports = { authorize };
