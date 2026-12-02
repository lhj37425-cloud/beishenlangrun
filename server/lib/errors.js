'use strict';

/** 业务错误基类：错误中间件按 code/status 输出 JSON。 */
class AppError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** 400 VALIDATION_ERROR，fields: {字段: 原因} */
class ValidationError extends AppError {
  constructor(fields) {
    super(400, 'VALIDATION_ERROR', '参数不合法', { fields });
    this.fields = fields;
  }
}

function notFound() {
  return new AppError(404, 'NOT_FOUND', '记录不存在');
}

module.exports = { AppError, ValidationError, notFound };
