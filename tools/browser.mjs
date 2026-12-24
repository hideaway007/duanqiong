// 截图和测试共用的浏览器：用本机已装的 chrome-headless-shell，不启动完整的 Chrome。可用环境变量 HEADLESS_SHELL 指定路径。
import { chromium } from 'playwright-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
const root = `${homedir()}/Library/Caches/ms-playwright`, pre = 'chromium_headless_shell-';
const find = () => readdirSync(root).filter((n) => n.startsWith(pre)).sort((a, b) => b.slice(pre.length) - a.slice(pre.length)).map((n) => `${root}/${n}/chrome-headless-shell-mac-arm64/chrome-headless-shell`).find(existsSync);
export const launch = (extra = []) => chromium.launch({ executablePath: process.env.HEADLESS_SHELL || find(), headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...extra] });
