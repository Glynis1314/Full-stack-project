module.exports = {
  content: ["./index.html", "./client/src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"]
      },
      colors: {
        surface: {
          0: "#080808",
          1: "#111111",
          2: "#181818",
          3: "#222222",
          4: "#2a2a2a"
        },
        border: {
          DEFAULT: "#2a2a2a",
          light: "#333333"
        }
      },
      boxShadow: {
        panel: "0 4px 24px rgba(0,0,0,0.6)",
        card: "0 2px 12px rgba(0,0,0,0.4)"
      }
    }
  },
  plugins: []
};
