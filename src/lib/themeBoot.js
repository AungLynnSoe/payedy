// <head> で最初に実行する小さなスクリプト。
// 保存済みのテーマカラー（src/lib/theme.js が保存）を、画面が描かれる前に当てて、ちらつきを防ぐ。
// layout.js（サーバー側）から読むので、このファイルには "use client" を付けない。
export const THEME_BOOT_SCRIPT = `try{var v=JSON.parse(localStorage.getItem("payedu-theme-vars")||"null");if(v){var s=document.documentElement.style;for(var k in v){s.setProperty(k,v[k]);}}}catch(e){}`;
