// The texts the "Card text fits" tests render: very long names, Chinese, Japanese and Korean, emoji (sequences, skin
// tones, flags and keycaps included), Arabic, Hebrew, and mixed directions. The test fonts in src/fonts/fixtures/ hold
// these characters, cut from the real fonts with fixtures/text.txt (see fonts/README.md), so a new sample's characters
// must go there too.

export const TEXT_SAMPLES = {
  latin: "@an-extremely-long-github-username · an-unusually-long-repository-name-that-goes-on-and-on-and-on",
  cjk: "非常に長いリポジトリ名のテスト · 中文仓库名称测试项目 · 繁體中文儲存庫名稱 · 한국어저장소이름테스트프로젝트",
  emoji: "👩‍💻 🚀 🎉 👍🏽 🇯🇵 #️⃣ ❤️ 🧑‍🤝‍🧑 ✨ 😀 shipping",
  arabic: "مستودع-عربي-طويل-جدا · مشروع الاختبار والتجربة الطويل",
  hebrew: "מאגר-עברי-ארוך-מאוד · פרויקט בדיקה ארוך במיוחד",
  mixed: "@user · مشروع-test-123 · פרויקט v2 · 漢字 🚀 · 42 stars",
} as const;
