/*
 * 公司资质数据（首页「公司资质」读这里，默认显示前 3 项，点「查看全部资质」展开；点图片可放大）。
 * 字段：title 名称；description 说明；image 图片路径（建议宽 1200 以内）；featured 首页优先展示；order 排序。
 * 本文件由数据驱动渲染（assets/js/render.js）；以后接后台时，只需把这里替换为接口数据。
 */
window.BSLR_DATA = window.BSLR_DATA || {};
window.BSLR_DATA.qualifications = [
  {
    "id": "international-talents-training-base",
    "title": "中国国际化人才培养基地",
    "description": "由中国留学人才发展基金会授牌的人才培养基地。",
    "image": "assets/img/qualifications/international-talents-training-base.jpg",
    "featured": true,
    "order": 1
  },
  {
    "id": "national-tech-incubator",
    "title": "国家级科技企业孵化器",
    "description": "国家科技部认定的国家级科技企业孵化器。",
    "image": "assets/img/qualifications/national-tech-incubator.jpg",
    "featured": true,
    "order": 2
  },
  {
    "id": "postdoctoral-station",
    "title": "深港产学研基地博士后科研工作站",
    "description": "由全国博士后管理委员会设立的博士后科研工作站。",
    "image": "assets/img/qualifications/postdoctoral-station.jpg",
    "featured": true,
    "order": 3
  },
  {
    "id": "guangdong-sme-service",
    "title": "广东省中小企业创业服务机构示范单位",
    "description": "广东省中小企业创业服务机构示范单位资料。",
    "image": "assets/img/qualifications/guangdong-sme-service.jpg",
    "featured": false,
    "order": 4
  },
  {
    "id": "science-education-base",
    "title": "深圳市科普教育基地",
    "description": "深圳市科普教育基地资料。",
    "image": "assets/img/qualifications/science-education-base.jpg",
    "featured": false,
    "order": 5
  },
  {
    "id": "science-association-base",
    "title": "深圳市科协学术活动基地",
    "description": "深圳市科学技术协会学术活动基地资料。",
    "image": "assets/img/qualifications/science-association-base.jpg",
    "featured": false,
    "order": 6
  },
  {
    "id": "innovation-manufacturing-platform",
    "title": "装备制造核心技术创新合作平台",
    "description": "深圳创新圈合作平台资料。",
    "image": "assets/img/qualifications/innovation-manufacturing-platform.jpg",
    "featured": false,
    "order": 7
  }
];
