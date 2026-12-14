# Radiance 2.9.0-1 · 飞牛原生应用

开发者 Radiance　发布者 伯承

[下载签名安装包](https://github.com/Bocheng8/radiance-fnos/releases/latest/download/radiance.fpk) · [校验值](https://github.com/Bocheng8/radiance-fnos/releases/latest/download/radiance.fpk.sha256)

## 使用

1. 使用 x86_64 的 fnOS，在应用中心手动安装 radiance.fpk。建议预留 4 GiB 以上安装空间，另留模型空间。运行不需要 Docker，也不会改动宿主驱动。
2. 飞牛系统需要安装适配目标显卡的 amdgpu 驱动。应用用户需要访问 /dev/kfd 与 /dev/dri/renderD*。支持范围受上游内核、显卡型号、驱动及模型限制。未对 ARM、所有 AMD 显卡或多卡组合做兼容保证。
3. 在应用设置授权一个专用可读写目录，重新打开桌面窗口。首页核对设备和可用内存。模型管理可扫描子目录下的 .rad 文件。删除会移除对应文件，请勿授权包含其他重要文件的目录。
4. 下载填写 Hugging Face 公开仓库的 组织/仓库名 和 main 分支根目录下完整的 .rad 文件名。可添加兼容的 HTTPS 加速源。仅从可信来源下载模型。
5. 推理设置保存后重新加载模型。默认使用 0 号 GPU，上下文 8192。引擎服务就绪后打开聊天，第一次提问可能需要等待权重加载。失败时查看监控中的日志。
6. API 默认关闭。仅在可信局域网开启，默认端口 8789，使用页面提供的密钥。OpenAI 客户端填写 http://NAS地址:8789/v1，模型 local。接口为明文 HTTP，不建议暴露到互联网。

## 验收

- 断开外网安装，确认窗口可打开，首次教程可跳过、重新打开，页面和脚本正常加载。
- 授权模型目录，用兼容显卡和小型 .rad 文本模型对话。核对显存、响应、卸载后显存回收及重新启动。
- 开启 API 后验证无密钥返回 401，带密钥调用 /v1/models 和 /v1/chat/completions，关闭后端口应释放。
- 未检测到可用设备时检查系统驱动、设备节点权限和 GPU 型号。核显的共享内存与显示的专用显存可能不同。

## 构建来源

https://codeberg.org/StillDeadcode/radiance
https://hub.docker.com/r/stilldeadcode/radiance/tags

构建阶段从固定摘要的上游发行镜像提取 Radiance 和依赖。安装阶段校验并展开随包运行库，重定位私有加载器。应用以普通应用用户运行，管理界面通过飞牛统一网关 Unix socket 提供。飞牛界面为独立实现，模型管理限定单卡、单文件。商业分发前请复核运行库许可与上游声明。
