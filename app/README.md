# 立核资产 · 开发与发行

用户操作、升级步骤和截图见[项目首页](../README.md)，版本差异见[更新记录](../CHANGELOG.md)。

## 构建

使用 Python 3.10+、JDK 17、Android SDK Platform 35 和 Build Tools 35.0.0。设置 `JAVA_HOME` 及 `ANDROID_HOME` 后，在本目录运行以下命令。无需 Gradle，构建过程不下载依赖。

```text
python build.py
```

脚本合并内置页面，调用 aapt2、javac、D8、zipalign 和 apksigner 构建并核验。中间文件写入仓库根目录下的 `work/build`，成品写入 `outputs`。支持通过 `JZ_JDK` 和 `JZ_TOOLCHAIN` 使用本地工具链，目录布局见 [build.py](build.py)。

- 默认密钥目录为仓库下的 `signing`。可通过 `JZ_KEYS` 指定仓库外的受保护目录。Windows 首次构建可以创建独立签名，口令由当前用户的 DPAPI 保护。其他平台需私下提供 `JZ_STOREPASS` 环境变量。
- 正式发行必须使用原有的 `ledger-release.p12` 和可用口令，先核对首页列出的签名证书摘要。自行编译使用新密钥时，无法覆盖官方版本。请用单独的测试设备，不要通过卸载来解决签名冲突。
- 禁止将签名、口令、真实账目、测试用仪器包和备份提交到仓库。请用 Git 标签归档源码，不要直接压缩本地开发目录。

## 测试

构建后在本目录运行。需 Node.js 22+ 和 Python 的 openpyxl。前两行分别检查账本与界面、原生加密与备份、提醒、工作簿及更新校验。最后三行需要额外安装 @napi-rs/canvas、Playwright 和 Chromium。设置 `EDGE_BIN` 可指定兼容的浏览器，设置 `CAPTURE_DOCS=1` 可用虚构数据刷新说明截图。

```text
node --test tests/ledger.test.js tests/picture.test.js tests/ui.test.js tests/settlement.test.js
python tests/native_test.py
node tests/rendercheck.cjs
python tests/photo_native_test.py
node tests/flows.cjs
```

发行前用独立的 Android 测试实例安装上一版，建立虚构账本、变更历史和收益，修改主题后覆盖安装新版。核对资产和偏好，处理定期、重启再次核对。另测试取消下载、安装授权、同版本拒绝更新、加密备份恢复。不要在真实账本上测试清除存储。

## 版本和发布约定

1. 以 [AndroidManifest.xml](AndroidManifest.xml) 为唯一版本来源。版本名为 `主.次.修订`，版本码为主版本 × 10000 + 次版本 × 100 + 修订号，后两项各 0–99。每次正式发布必须递增。构建时会检查一致性并将版本名注入界面。
2. 更新 [release-notes.txt](release-notes.txt)、[更新记录](../CHANGELOG.md) 与首页下载链接，运行构建和测试。检查本次内容和签名。提交后建立对应的带注释标签，例如 `v2.1.0`。
3. 用该标签创建 GitHub Release 草稿。附上同一次构建输出的 `lihezichan-2.1.0.apk`、`update.json` 和 `SHA256SUMS.txt`，以及从该标签导出的源码 ZIP。按实际版本替换示例文件名。核验所有文件后再发布为最新稳定版。预发布版不得设为最新稳定版。
4. 匿名读取[最新版本清单](https://github.com/Cuoyobe/lihezichan/releases/latest/download/update.json)，核实版本、大小与 SHA-256，下载正式 APK 复核。已发布的标签和文件不重写，修正应发布递增版本。

## 代码与数据边界

- `assets/ledger.js` 以整数分记账，`assets/ui.js` 负责表单和确认写入，`assets/picture.js` 绘制分享图。WebView 只渲染 APK 内置资源，禁止网络加载。
- `src/Vault.java` 与 `Sealed.java` 保持原账本格式 2、Keystore 别名和私有文件名不变。账本采用 AtomicFile 写入，上限 16 MB。备份采用独立随机盐、PBKDF2-HMAC-SHA256 与 AES-GCM。遇到无法读取的旧账本会进入恢复页。以后改变数据结构时，需同时测试正常打开、备份恢复和回退副本的幂等迁移。
- `src/Release.java` 限制下载地址、重定向、大小和摘要。`AppUpdates.java` 从已安装包读取版本，检查归档包、系统兼容性和签名。首选本仓库版本标签路径。临时连接故障时，改用同一仓库的 GitHub Releases API 查找正式版的文件编号，只重试一次。忽略远端提供的链接。取消后过期回调作废。
- `UpdateProvider.java` 只授权读取随机命名的更新包。安装缓存、图片分享缓存和本地账本使用不同目录。更新成功触发 `MY_PACKAGE_REPLACED`，清理安装缓存并刷新提醒。临时包超过 24 小时不可读，下次启动清理。
