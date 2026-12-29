# 资产总览 2.0.2

这是一个个人离线账本。Android 端用 Java 实现加密存储、通知、桌面小组件和系统文件选择。界面由系统 WebView 载入 APK 内置的 HTML、CSS 与 JavaScript。全部功能免服务器，手机端没有网络权限。最低 API 26，目标 API 35，建议使用已更新的系统 WebView。

## 从 2.0.1 升级

1. 先从「我的」导出一份加密备份，妥善保管备份密码。保留旧版，直接安装同签名的 2.0.2 安装包。若系统提示签名不同，请停止安装并核对文件来源。
2. 首次打开后核对总资产和类别。「定期存款」保持原名，「定期及其他理财」更名为「其他理财」。旧版自定义名称、记录、金额保持不变。若已有同名自定义分类，系统分类会带后缀以便区分。旧版 Excel 中的分类名仍可导入。
3. 在首页「总资产」右侧点「生成图片」。预览按资产类别汇总，和首页使用相同的折算金额。图中包含日期、资产总额、环形图、分类名、占比和金额。隐藏的一级分类会合并为「已隐藏分类」。不列出单笔明细、持有机构、债务或备注。缺汇率的资产不计入图中总额，图底会显示提示。
4. 「隐藏金额」初始跟随首页，可仅对本张图片切换。勾选后仍可看到分类名称、颜色和占比。若自定义分类名含隐私信息，请先核对。保存到系统相册的 PNG 可以被有相册访问权限的应用读取，也可能被用户启用的相册同步功能备份。
5. Android 10 及以上可选择「保存到相册」，目录为 Pictures/资产总览。Android 8、9 在系统文件选择器中选择本机 Pictures 目录。点「分享」时直接打开系统分享面板，原图不会自动写入相册。应用只为本次分享生成临时只读图片，读取期限最多 30 分钟。接收方保存的副本由接收方管理。
6. 选中图中扇区或图例会放大该分区，再点一次取消。主界面切换和创建成功有短动画。系统关闭动画时，应用会跳过这些动画。

## 文件布局

- AndroidManifest.xml 与 res 存放入口、权限、通知与小组件资源。
- src/Main.java 管理页面、权限及文件选择。Vault.java 负责 Android Keystore 与原子文件。Sealed.java 负责本地密文和独立密码备份。Workbook.java 读写无公式 xlsx。
- Schedule.java、ReminderPlan.java、Summary.java 处理提醒和桌面信息。PictureProvider.java 处理相册保存和单图只读分享。
- assets/ledger.js 是以整数分为单位的账本逻辑，assets/ui.js 提供中文界面。assets/picture.js 生成预览和导出共用的画布。assets/shell.html 是构建模板。
- tests 包含纯逻辑、模拟 DOM 和 JVM 测试。工具不向设备安装任何东西。
- 本包上一级的「离线演示.html」使用虚构数据，可用桌面浏览器查看。演示只使用内存，刷新即重置，不能替代安卓应用。请勿输入真实资产。桌面演示可下载模拟 PNG。系统分享、相册保存、通知、加密及账本文件操作仅在 APK 内可用。

## 构建

在有 Python 3.10 以上、JDK 17、Android SDK Platform 35 和 Build Tools 35.0.0 的环境中执行。设置 JAVA_HOME 及 ANDROID_HOME，或者保留原工作区的 work/toolchain 目录。源码可放在项目根目录下的 app 文件夹。

1. 在 app 文件夹运行 python build.py。
2. build.py 使用 aapt2 编译资源，用 javac 和 D8 生成 DEX。随后 zipalign 对齐并使用 apksigner 签名及验证。结果写入相邻的 outputs 文件夹，中间文件位于 work/build。
3. 在 Windows 上首次构建会生成独立签名文件，口令经当前 Windows 用户的 DPAPI 保护。其他平台需设置私密环境变量 JZ_STOREPASS。JZ_KEYS 可指定密钥目录。
4. 更新本次安装包时必须沿用原签名和包名 cn.jingzhi.ledger，并提高 versionCode。原项目使用独立 signing 文件夹中的 ledger-release.p12 与 local.dpapi。请保护好原 Windows 账户和密钥。源码包没有私钥，单独重建会产生新签名，不能直接覆盖本次安装包。迁移开发电脑时请通过受保护渠道独立迁移密钥与可用口令。不要把密钥或口令放入源码仓库。
5. 不建议卸载后换签名。若确需重装，先用应用导出加密备份，并在另一台设备核实能成功恢复。

## 测试

在构建完成后运行以下命令。Node 22 以上用于测试，JDK 17 和 Python openpyxl 用于验证 xlsx 互通。

```text
node --test tests/ledger.test.js tests/picture.test.js tests/ui.test.js
python tests/native_test.py
```

如需复查图片，可在安装了 @napi-rs/canvas 的 Node 环境下运行下面的命令。第一条在 work 目录中输出虚构数据的 PNG。第二条使用同一份 PictureProvider.java 和模拟的 Android 服务，在 JVM 内验证只读图片分享、过期、相册写入与失败清理。也可直接为第二条命令提供任意一张不含隐私信息的测试 PNG 路径。

```text
node tests/rendercheck.cjs
python tests/photo_native_test.py
```

模拟 DOM 用于检查打包后的页面逻辑，不能验证真实屏幕布局、Android Keystore、权限、通知投递或小组件。相册保存、系统分享面板和动画实际观感需在目标手机核验。请以虚构数据测试预览、勾选隐藏金额后保存、取消分享、选择接收应用、快速切换分类和连续创建。安卓内部「我的」页的本机自检使用独立测试文件。

## 统计与文件边界

- 金额以分存储，汇率精度为六位小数。金额与汇率由用户核实，未填汇率的资产有显式提示。
- 历史按账本变更日期保存，每日取最后一次汇总。补录历史汇率不会倒改历史快照，汇差按录入当天的持仓重估。预期利息按单利计算，最终依实际到账。
- 所有账本写入通过 Android AtomicFile，密钥由 Android Keystore 生成。完整账本上限约 16 MB。换机备份为 .jzb，使用独立随机盐、PBKDF2-HMAC-SHA256 和 AES-GCM。忘记密码不能从备份找回。
- xlsx 是明文数据交换格式。读取模板第一张表，最多 5000 条明细，包含公式的文件会拒绝，重复或错误的数据行预览后跳过。
- 通知依赖用户授权和设备省电策略。不要把此提醒用作关键还款或赎回的唯一路径。
