import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("App crashed:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#1a1c2e",
            color: "#edeef7",
            fontFamily: "Inter, sans-serif",
            textAlign: "center",
            padding: 20,
          }}
        >
          <h2 style={{ fontFamily: "Fraunces, serif", marginBottom: 12 }}>
            Something went wrong
          </h2>
          <p style={{ color: "#9497b8", marginBottom: 20 }}>
            Try reloading the page. If the problem continues, your data is safe.
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: "#6c5ce7",
              color: "#fff",
              border: "none",
              padding: "10px 20px",
              borderRadius: 8,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;