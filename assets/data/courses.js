/*
 * AI 课程数据（courses.html 列表、course.html?id=xxx 详情都读这里）。
 * 字段：name 课程名；category 分类；cover 封面（16:9，建议 1200×675）；summary 一句话目标；intro 课程介绍；
 *       audience 适合人群；teacherIds 授课讲师（填 team.js 里的 id）；facts 课程信息 [名称, 内容]；
 *       outline 课程大纲；outcomes 学完你能做到 [标题, 说明]；clips 课程片段封面（视频暂不上线，只显示封面）；order 排序。
 * 本文件由数据驱动渲染（assets/js/render.js）；以后接后台时，只需把这里替换为接口数据。
 */
window.BSLR_DATA = window.BSLR_DATA || {};
window.BSLR_DATA.courses = [
  {
    "id": "aigc-teacher",
    "name": "AIGC 技术应用与教学实践（教师班）",
    "category": "AIGC 课程",
    "cover": "assets/img/courses/aigc-teacher.jpg",
    "summary": "学会用 AI 生成图像和视频，并能独立设计、讲授一节 AIGC 入门课",
    "intro": "共 54 课时，线下实操与线上带练结合。老师先亲手掌握 AI 图像与视频的创作方法，再把技术点转化为课堂上的教学任务、教案和练习，最后通过试讲和同伴反馈，完成一节可以直接上课的 AIGC 入门课。结业颁发师资培训结业证明。",
    "audience": "希望把 AIGC 引入课堂的高校教师，小班教学",
    "teacherIds": [
      "huang-wending"
    ],
    "facts": [
      [
        "课时",
        "54 课时"
      ],
      [
        "形式",
        "线下实操 + 线上带练"
      ],
      [
        "班型",
        "小班教学"
      ],
      [
        "结业",
        "师资培训结业证明"
      ]
    ],
    "outline": [
      "AIGC 认知与工具环境",
      "提示词与 AI 图像生成",
      "构图、分镜与角色一致性",
      "AI 视频生成",
      "脚本、配音与剪辑",
      "教学转化：教案、练习与试讲"
    ],
    "outcomes": [
      [
        "掌握创作方法",
        "亲手掌握 AI 图像与视频的创作方法。"
      ],
      [
        "转化为教学",
        "把技术点转化为课堂上的教学任务、教案和练习。"
      ],
      [
        "完成一节入门课",
        "通过试讲和同伴反馈，完成一节可以直接上课的 AIGC 入门课。"
      ]
    ],
    "clips": [
      {
        "title": "AI 生成示例：剧情带货短片",
        "cover": "assets/img/courses/aigc-teacher-clip-1.jpg"
      }
    ],
    "order": 10
  },
  {
    "id": "aigc-student",
    "name": "AIGC 数字内容创作技术实战（学生班）",
    "category": "AIGC 课程",
    "cover": "assets/img/courses/aigc-student.jpg",
    "summary": "独立完成个人 AI 图像作品集，并与小组一起做出一条完整的 AI 短片",
    "intro": "共 56 课时，线下与线上结合，机房实操，零基础可学。从 AI 图像入门，逐步掌握构图、角色设计、AI 视频生成、分镜脚本、配音配乐与剪辑，每天完成一件可检查的作品，结课时以小组完成 30–90 秒 AI 短片并展映答辩。结业颁发课程结业证明（非学历证书）。",
    "audience": "对 AI 内容创作感兴趣的学生，零基础可学",
    "teacherIds": [
      "huang-wending"
    ],
    "facts": [
      [
        "课时",
        "56 课时"
      ],
      [
        "形式",
        "线下与线上结合，机房实操"
      ],
      [
        "基础",
        "零基础可学"
      ],
      [
        "结业",
        "课程结业证明（非学历证书）"
      ]
    ],
    "outline": [
      "AIGC 通识与主流工具",
      "提示词与 AI 图像生成",
      "构图、分镜与角色一致性",
      "AI 视频生成与多参考输入",
      "分镜脚本、声音设计与剪辑",
      "行业方向与工作流自动化",
      "结业短片创作与展映"
    ],
    "outcomes": [
      [
        "掌握完整流程",
        "从 AI 图像入门，逐步掌握构图、角色设计、AI 视频生成、分镜脚本、配音配乐与剪辑。"
      ],
      [
        "每天一件作品",
        "每天完成一件可检查的作品，积累个人 AI 图像作品集。"
      ],
      [
        "小组完成短片",
        "结课时以小组完成 30–90 秒 AI 短片，并展映答辩。"
      ]
    ],
    "clips": [
      {
        "title": "黄文定老师谈 AI 剧情短片",
        "cover": "assets/img/courses/aigc-student-clip-1.jpg"
      },
      {
        "title": "什么是 AI 剧情带货｜黄文定老师",
        "cover": "assets/img/courses/aigc-student-clip-2.jpg"
      },
      {
        "title": "AI 生成示例：剧情带货短片",
        "cover": "assets/img/courses/aigc-student-clip-3.jpg"
      }
    ],
    "order": 10
  }
];
