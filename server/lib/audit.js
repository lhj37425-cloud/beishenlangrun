'use strict';

/** 写审计日志：detail 只记摘要（标题等），不记密码、正文全文。 */
function writeAudit(db, { req, action, entity = '', entityId = null, detail = {} }) {
  const user = req && req.user ? req.user : null;
  let ip = null;
  if (req) {
    ip = req.ip || (req.headers && req.headers['x-forwarded-for']) || null;
  }
  let detailJson = '{}';
  try {
    detailJson = JSON.stringify(detail);
  } catch {
    detailJson = '{}';
  }
  db.prepare(
    `INSERT INTO audit_logs (user_id, username, action, entity, entity_id, detail_json, ip)
     VALUES (?,?,?,?,?,?,?)`
  ).run(
    user ? user.id : null,
    user ? user.username : '',
    action,
    entity,
    entityId,
    detailJson,
    ip
  );
}

module.exports = { writeAudit };
