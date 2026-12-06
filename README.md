# AI 项目作品集

柴瑾媛的简历 AI 作品与药店 AI 作品，统一存放于 `AI-project/`。

## 在线查看

- [作品总览](https://chaijinyuan0219.github.io/My-AI-Project/AI-project/)
- [简历 AI 作品](https://chaijinyuan0219.github.io/My-AI-Project/AI-project/resume-ai/)
- [完整简历](https://chaijinyuan0219.github.io/My-AI-Project/AI-project/resume-ai/resume.html)
- [药店 AI 经营助手](https://chaijinyuan0219.github.io/My-AI-Project/AI-project/pharmacy-ai/)

## 目录

```text
AI-project/
├── index.html                 # 两个作品的总览入口
├── resume-ai/
│   ├── index.html             # 个人介绍与 AI 产品作品集
│   ├── resume.html            # 完整简历
│   └── assets/                # 头像、项目图片、简历与项目 PDF
└── pharmacy-ai/
    └── index.html             # 药店经营助手交互原型
```

根目录的 `index.html`、`resume.html` 和旧 `pharmacy-ai/index.html` 仅作兼容跳转，原分享链接继续可用。后续修改请更新 `AI-project/` 下对应作品。

## 发布

GitHub Pages 使用 main 分支根目录发布，保留根目录的 `.nojekyll`。简历作品使用相对路径读取同目录资源。药店作品使用示例数据，未接入真实业务系统或大模型，不会实际采购、调拨或发送营销消息。
