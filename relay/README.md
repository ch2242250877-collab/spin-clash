# 可选的 TURN 中继

当前公网中继未启用。根目录的 `relay.json` 只保存公开的 HTTPS 接口地址。保持 `endpoint` 为空即可使用直连。单机和本机标签页都无需部署服务器。

## 使用临时凭证接口

1. 在服务器上提供 GET 接口，返回包含 `iceServers` 数组的 JSON。各项使用标准 WebRTC 的 `urls`、`username`、`credential` 字段。只返回有时效的凭证。推荐提供 UDP 和 TLS 443 两种地址。
2. 接口允许游戏所在的来源跨域读取，设置 `Cache-Control: no-store`。不要把长期密钥、账号密码或带令牌的地址放入仓库。客户端不携带 Cookie，不跟随重定向。
3. 将根目录 `relay.json` 的 `endpoint` 改成已部署的接口地址，例如 `https://relay.example.org/ice`。配置文件独立于游戏构建，改动后发布即可。直接打开本地 HTML 时不会请求中继。
4. 进入「双人对战」检测联机服务。看到「已获取中继凭证」表示获取成功。两台设备实际加入同一间房后，以界面显示的「直连」或「中继」判断线路。直连可用时不一定经过 TURN。

## 使用附带的 Cloudflare Worker 示例

本目录提供可选示例，没有创建任何云服务。启用后可能产生服务费用。先在自己的账户设置用量告警和访问限制。

1. 按 [Cloudflare TURN 凭证说明](https://developers.cloudflare.com/realtime/turn/generate-credentials/) 创建 TURN Key。保留该 Key 的 ID 和密钥。无需向游戏提供账户 API 令牌。
2. 在 `relay` 目录核对 `wrangler.jsonc` 中的 ORIGIN。值为游戏网页的来源，不带路径和尾斜杠。LIMITER 使用独立的命名空间，默认每个来源 IP 每分钟可请求 12 次。
3. 在已登录的 Wrangler 环境部署 Worker，再通过交互式密钥输入设置 TURN_KEY_ID 和 TURN_KEY_API_TOKEN。后者填 TURN Key 的 secret。未配置时接口会返回 503。

```sh
npx wrangler deploy
npx wrangler secret put TURN_KEY_ID
npx wrangler secret put TURN_KEY_API_TOKEN
```

4. 将部署地址后加上 `/ice`，按上节设置 endpoint。签发的凭证有效期为 30 分钟。不同来源或方法返回 403，触发限流返回 429，上游异常返回 502。
5. 关闭时清空 endpoint 并发布配置，同时停用 Worker 或撤销服务端密钥。已签发的凭证可能在到期前仍然可用。

来源校验和 [Worker 限流](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) 只能减少滥用。公开发布前应根据访问规模增加用户认证或人机验证、配额与费用监控。不要记录返回的凭证。

## 验收

在仓库根目录运行 `npm --prefix src ci` 和 `node --test tests/rooms.mjs`，检查房间恢复、消息去重、双方结算和凭证接口。自动测试不消耗公网中继流量。

实机验收时用两台设备分别接入 Wi-Fi 和移动网络。进入房间，检查延迟并完成一局。第二局中让客机短时断网，看到倒计时后恢复网络。确认原局继续，双方结算一致。另测断网超过 30 秒及主动退出。两个同浏览器标签页只验证本机通道。
