const AuthIllustration = ({ title, subtitle }) => {
  return (
    <div className="illustration-panel">
      <div className="floating-blob blob-1" />
      <div className="floating-blob blob-2" />
      <div className="floating-blob blob-3" />

      <div className="mock-window">
        <div className="mock-titlebar">
          <span className="mock-dot red" />
          <span className="mock-dot yellow" />
          <span className="mock-dot green" />
          <span className="mock-window-title">Daybook</span>
        </div>

        <div className="mock-body">
          <div className="mock-stats-row">
            <div className="mock-stat-chip blue" />
            <div className="mock-stat-chip green" />
            <div className="mock-stat-chip orange" />
          </div>

          <div className="mock-content-row">
            <div className="mock-checklist">
              <div className="mock-task t1">
                <span className="mock-checkbox" />
                <span className="mock-line" />
              </div>
              <div className="mock-task t2">
                <span className="mock-checkbox" />
                <span className="mock-line short" />
              </div>
              <div className="mock-task t3">
                <span className="mock-checkbox" />
                <span className="mock-line" />
              </div>
              <div className="mock-task t4">
                <span className="mock-checkbox" />
                <span className="mock-line short" />
              </div>
            </div>

            <svg className="mock-donut" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="32" fill="none" stroke="#e0e7ff" strokeWidth="10" />
              <circle
                className="mock-donut-ring"
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="#3b82f6"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray="201"
                transform="rotate(-90 40 40)"
              />
            </svg>
          </div>
        </div>
      </div>

      <div className="illustration-text">
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </div>
    </div>
  );
};

export default AuthIllustration;