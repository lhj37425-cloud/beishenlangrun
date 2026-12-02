/**
 * 上传规则（前后端共用唯一来源，design.md 6.1）。
 * UMD：浏览器挂 window.BSLR_UPLOAD_RULES，Node 端 require 同一文件。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BSLR_UPLOAD_RULES = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5MB
  var VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 50MB
  var IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
  var VIDEO_EXTS = ['.mp4'];
  var IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
  var VIDEO_MIMES = ['video/mp4'];

  function mb(bytes) {
    return Math.round(bytes / (10 * 1024 * 1024)) / 100; // 一位小数
  }

  /**
   * 前端预校验（只用 name/size/type，仅体验用途；服务端校验必须完整独立）。
   * 返回 null 或中文错误信息。
   */
  function checkClientFile(file, kind) {
    if (!file || !file.name) return '未选择文件';
    var exts = kind === 'video' ? VIDEO_EXTS : IMAGE_EXTS;
    var max = kind === 'video' ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;
    var label = kind === 'video' ? '视频' : '图片';
    var dot = file.name.lastIndexOf('.');
    var ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
    if (exts.indexOf(ext) < 0) {
      return label + '仅支持 ' + exts.join(' / ') + ' 格式';
    }
    // MIME 白名单（浏览器可能不填 type，为空时跳过，交给服务端完整校验）
    var mimes = kind === 'video' ? VIDEO_MIMES : IMAGE_MIMES;
    var mime = String(file.type || '').toLowerCase();
    if (mime && mimes.indexOf(mime) < 0) {
      return label + '仅支持 ' + mimes.join(' / ') + ' 类型（当前 ' + mime + '）';
    }
    if (typeof file.size === 'number' && file.size > max) {
      return label + '文件超过 ' + max / (1024 * 1024) + 'MB 上限（当前 ' + mb(file.size) + 'MB）';
    }
    return null;
  }

  return {
    IMAGE_MAX_BYTES: IMAGE_MAX_BYTES,
    VIDEO_MAX_BYTES: VIDEO_MAX_BYTES,
    IMAGE_EXTS: IMAGE_EXTS,
    VIDEO_EXTS: VIDEO_EXTS,
    IMAGE_MIMES: IMAGE_MIMES,
    VIDEO_MIMES: VIDEO_MIMES,
    checkClientFile: checkClientFile
  };
});
