# 心动小宇宙

一个移动端优先、完全离线的情侣互动小游戏原型。包含：

- 情侣真心话：300 条深聊题目统一随机，不显示题目类别。
- 情侣卡牌：Lv.1–Lv.5 的执行类双人大冒险。
- 情侣飞行棋：100 格不规则航线，只有 5 个安全格；普通落点触发行动任务，部分格子会触发陷阱回退。
- 内容库：支持跨类型模糊搜索，以及内置与本地题库的逐条查看、编辑、删除；支持手动新建与粘贴 JSON 导入。内置内容的修改和删除仅保存在本机，可一键恢复。
- 卡牌等级：可新增、改名和删除未被引用的等级；行动卡会按当前等级配置维护与抽取。

项目包含最小 PWA 配置：首次打开后，浏览器会缓存应用壳，可在无网络时再次打开；也可在手机浏览器中添加到主屏幕。后续如需上架原生应用商店，可用 Capacitor 将这一前端打包为 iOS/Android App。

## 本地运行

在项目根目录执行：

```bash
python3 -m http.server 4173
```

然后在浏览器打开 `http://localhost:4173`。

## Android APK

项目已包含 Capacitor Android 工程。安装 JDK 17、Android SDK Platform 36 与 Build Tools 后，可执行：

```bash
npm run android:debug
```

生成文件位于 `android/app/build/outputs/apk/debug/app-debug.apk`。

### 免 Android Studio 构建

推送到 GitHub 的 `main` 分支后，会自动执行 **Build Android APK**。打开仓库的 **Actions**，进入最新一次成功运行，在页面底部的 **Artifacts** 下载 `heart-universe-debug-apk`，解压后即可得到 `app-debug.apk` 并安装到安卓手机。

所有用户新增内容保存在浏览器的 `localStorage` 中；清除浏览器站点数据会一并清除这些内容。

## JSON 导入示例

```json
{
  "name": "我们的周末",
  "items": [
    {
      "type": "truth",
      "text": "如果明天完全没有安排，你最想和我怎么度过？"
    },
    {
      "type": "action_card",
      "level": 2,
      "text": "给对方一个不少于 20 秒的拥抱。"
    },
    {
      "type": "chess_event",
      "text": "这是幸运航线：再掷一次骰子。",
      "effect": "roll_again"
    }
  ]
}
```

飞行棋内容会作为落点行动任务使用；导入时 `effect` 字段会被忽略。
