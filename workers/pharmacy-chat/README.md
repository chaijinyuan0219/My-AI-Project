# 小店经营助手第一阶段问答接入

首页输入框、经营工作台、提问记录重发、提问快捷键共用原来的 ask 函数。页面仍为单文件原生 HTML、CSS、JavaScript 和 Hash 路由。分析页 biAsk、运营页 opsAsk 以及咨询和审方流程保留原来的样例逻辑。工作台不再用样例销售额、会员数或库存回答问题。

## 交付文件

| 文件 | 作用 |
| --- | --- |
| AI-project/pharmacy-ai/index.html | 聊天请求、等待动画、失败重试、上下文、地址配置。无需构建 |
| workers/pharmacy-chat/worker.mjs | POST /api/chat、校验、限流、安全处理、OpenAI Responses API |
| workers/pharmacy-chat/wrangler.jsonc | 模型、来源白名单及两个 Cloudflare 限流绑定 |
| workers/pharmacy-chat/capabilities.mjs | 第二阶段接口定义，均返回 501 |
| workers/pharmacy-chat/dev.mjs | 只在本机回环地址运行的开发服务 |
| workers/pharmacy-chat/worker.test.mjs 和 chat.test.mjs | 不需要密钥的接口和聊天联测 |
| workers/pharmacy-chat/.gitignore 和 README.md | 本地密钥排除规则和本说明 |

仓库从项目根目录进入 `workers/pharmacy-chat`。本地交付目录从 `outputs` 进入同名子目录，前端在 `outputs/pharmacy-ai/index.html`。请不要编辑旧网址的跳转文件。

## 一 先在本机验证

使用 Node.js 22.13 或更高版本及 npm。进入后端目录，以下命令均在该目录运行。

```sh
node --test worker.test.mjs chat.test.mjs
```

自动测试使用真实页面脚本和 Worker 处理函数，模拟 OpenAI 的 HTTP 响应及限流绑定，不访问模型或计费。浏览器渲染与 Cloudflare 的实际限流需单独验证。

在 [OpenAI 项目控制台](https://platform.openai.com/api-keys) 创建项目专用密钥，确认项目已开通 API 计费并可访问 gpt-5.4-mini。在后端目录新建本地文件 `.dev.vars`，仅在这份被忽略的文件里将下方占位文字替换为密钥。也可以只给运行 dev.mjs 的后端进程配置同名环境变量。

```dotenv
OPENAI_API_KEY=在本机替换
```

不要把密钥放在网页、wrangler.jsonc、GitHub Pages、命令参数或截图中。用 `git check-ignore .dev.vars` 确认 Git 已忽略它。不要用静态文件服务器公开后端目录或仓库根目录。

```sh
node dev.mjs
```

打开 [本地工作台](http://127.0.0.1:8787/#/home)。这个开发服务仅提供页面与 API，用内存计数模拟限流。更换密钥后重启，按 Ctrl+C 停止。无密钥时普通问题应显示服务不可用，不会生成假答案。用真实密钥发问会产生 API 用量。

1. 输入“请为药店设计一次晨会，重点是晚班交接”，再追问“把刚才第二个环节改成店长口吻”。确认回答连贯。浏览器网络面板只应看到 /api/chat 请求，内容仅为问题和近期对话。
2. 点击“新对话”或更换门店、周期。下一次请求的 history 应为空。请求期间切换新对话，旧回答不能出现。
3. 断网发问，恢复网络后点击“重新发送”。原问题仅显示一次。如果长时间无响应，后端约 25 秒超时，前端约 32 秒停止等待。
4. 询问“这个药一次吃几片”和“本店这个药还有货吗”。应看到专业人员提示或无法核验提示。避免使用真实患者资料。
5. 一分钟内连续提交超过十次本地安全提示类问题，验证 429，再等待一分钟重试。不要用会实际付费的普通问题做压力测试。

## 二 部署 Cloudflare Worker

使用有 Workers 权限的 Cloudflare 账号。在 wrangler.jsonc 中核对 name、ALLOWED_ORIGINS、OPENAI_MODEL。来源只含协议和域名，不能含路径、末尾斜杠或 #/home。若有自定义域名，可用英文逗号分隔多个精确来源。确保 71401 和 71402 两个限流命名空间没有被其他项目占用。

```sh
npx wrangler@4 login
npx wrangler@4 deploy --dry-run
npx wrangler@4 deploy
npx wrangler@4 secret put OPENAI_API_KEY
```

使用支持 ratelimits 的 Wrangler 4.36 或更新的 4.x 版本。首次部署建立 Worker，未设置密钥前正常问答返回 503。执行最后一条命令时在交互提示中粘贴密钥，Cloudflare 将它作为 Worker Secret 保存。也可在 Cloudflare 控制台该 Worker 的 Settings → Variables and Secrets 添加同名 Secret 并部署。密钥轮换也使用 secret put，验证后再撤销旧密钥。

记录终端显示的 HTTPS Worker 域名。先用以下 PowerShell 请求验证真实工作台来源，将第一行替换为实际域名。不能通过浏览器直接打开 API 地址测试 POST。

```powershell
$workerOrigin = 'https://pharmacy-chat.你的子域名.workers.dev'
$chatBody = @{message='如何安排药店晨会？';history=@()} | ConvertTo-Json
Invoke-RestMethod -Uri "$workerOrigin/api/chat" -Method Post -Headers @{Origin='https://chaijinyuan0219.github.io'} -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($chatBody))
```

正常返回 answer。403 检查来源，400 或 413 检查请求长度，429 检查限流及 OpenAI 项目额度，502 检查密钥、模型权限及上游状态，503 检查 Secret 和限流绑定，504 稍后重试。后端不会把原始供应商错误、密钥或对话写入应用日志。

## 三 配置 GitHub Pages 并上线

1. 在功能分支的 `AI-project/pharmacy-ai/index.html` 搜索 `const CHAT_WORKER_ORIGIN = '';`。把空字符串改为实际部署得到的 HTTPS 根域名，例如 `'https://pharmacy-chat.example.workers.dev'`。页面会自行追加 /api/chat。此值公开可见，只填写域名。
2. 确认 Git 变更中没有密钥、.dev.vars、.env 或 .wrangler 目录。提交地址配置，将功能分支合入 main。沿用现有根目录 GitHub Pages 部署，等待 Pages 构建成功。无需在 Pages 配置 OpenAI 凭据，也无需改变站点路径。
3. 打开 [线上工作台](https://chaijinyuan0219.github.io/My-AI-Project/AI-project/pharmacy-ai/#/home)，强制刷新。复测首页提问、追问、重发、门店切换、经营报告和独立业务模块。浏览器应看到 Worker 的 OPTIONS 和 POST 成功返回，无任何 OpenAI Authorization 请求头。
4. 如发布后出现故障，回退前端发布提交并重新发布 Pages。必要时在 Cloudflare 回退 Worker 版本或停用对应路由。两边独立部署，回滚网页不会停止后端服务。

## 对话和安全边界

前端只向服务发送 message 以及最多六轮、合计一万个字符的近期 history。单条问题最多一千个 UTF-16 代码单元，整个请求最多 48 KiB。上下文只留在当前页面内存，刷新后清空。原提问记录仍在当前浏览器保存最近二十条问题。点击记录会作为新会话重新提交。请使用匿名或虚构信息。身份表单、处方、附件、销售样例和会员名单不会自动加入请求。

Worker 使用 OpenAI /v1/responses，设置 store 为 false，不使用跨会话响应 ID。该设置不代表供应商零留存。普通回答通过结构化分类、输出检查和文本转义后展示。显式剂量、处方、诊断和数据查询会优先触发本地提示。安全提示不会加入后续模型上下文。规则与模型分类都可能误判，不能用作临床决定或真实业务凭证。若更换模型，需验证其支持 Responses API、严格 JSON Schema 以及 low 推理强度。

当前按客户端 IP 每分钟约十次、站点每分钟约一百次限流，Cloudflare 在各节点独立计数。Origin 白名单用于浏览器跨域控制，无法验证调用者身份。对公众开放前按实际预算调整上限和用量告警。需要仅员工使用时应增加后端身份验证，不能依赖现有演示身份或前端静态口令。

## 后续能力

以下 POST 路径均为占位，返回 501，不调用模型，不向模型暴露工具，也不会执行采购、发送消息或改动库存。

| 接口 | 接入前需要核实的数据 |
| --- | --- |
| /api/drugs/search | 已核准的药品说明书和知识库 |
| /api/products/recommend | 真实商品目录与药师审核规则 |
| /api/analytics | 已授权门店的 POS 交易记录 |
| /api/marketing/copy | 经审批的活动与授权范围 |
| /api/inventory/replenish | 库存、在途、批次和销量 |

接入前由服务端校验身份、门店权限、来源及更新时间。缺少可信记录时应明确返回查无数据。不得把页面样例、用户自由文本或历史模型输出当作数据库查询结果。

参考 [OpenAI 快速入门](https://developers.openai.com/api/docs/quickstart)、[结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs)、[Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) 和 [Cloudflare 限流绑定](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)。
