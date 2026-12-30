
import { Link } from "react-router-dom";

const roadmapGroups = [
  {
    id: "01",
    status: "PLANNED",
    label: "Personalisation",
    title: "A dashboard that tells you more.",
    description:
      "Move beyond simply displaying financial numbers. Make the dashboard more useful by highlighting the information that deserves attention.",
    icon: "◫",
    features: [
      {
        title: "Personalised financial highlights",
        description:
          "Bring important changes in balances, spending and savings into a clear monthly overview.",
      },
      {
        title: "Smarter budget alerts",
        description:
          "Make it easier to notice when spending approaches a budget limit.",
      },
      {
        title: "Upcoming payment overview",
        description:
          "Improve visibility into recurring transactions and upcoming financial commitments.",
      },
    ],
  },
  {
    id: "02",
    status: "PLANNED",
    label: "Deeper insights",
    title: "Understand the story behind your money.",
    description:
      "Turn financial records into more useful explanations, comparisons and observations that help users understand their habits.",
    icon: "⌁",
    features: [
      {
        title: "Advanced spending comparisons",
        description:
          "Compare income, expenses and category-wise spending across different periods.",
      },
      {
        title: "Monthly financial review",
        description:
          "Bring key financial movements and progress into one readable review.",
      },
      {
        title: "Improved AI financial assistant",
        description:
          "Explore a more conversational way to ask questions about calculated financial summaries.",
      },
    ],
  },
  {
    id: "03",
    status: "PLANNED",
    label: "Planning tools",
    title: "Make financial planning more practical.",
    description:
      "Improve the tools that help users plan spending, track progress and work towards financial goals.",
    icon: "◎",
    features: [
      {
        title: "Advanced goal tracking",
        description:
          "Provide clearer progress views and more useful milestones for savings targets.",
      },
      {
        title: "Budget recommendations",
        description:
          "Explore suggestions based on recorded spending patterns and budget usage.",
      },
      {
        title: "Advanced financial calculators",
        description:
          "Expand the collection of planning calculators for common personal finance scenarios.",
      },
    ],
  },
  {
    id: "04",
    status: "PLANNED",
    label: "Reports and control",
    title: "More clarity. More control.",
    description:
      "Make it easier to review financial information, manage account preferences and understand the FinPilot experience.",
    icon: "▤",
    features: [
      {
        title: "Advanced reports",
        description:
          "Explore richer financial summaries, period comparisons and export options.",
      },
      {
        title: "Subscription management",
        description:
          "Introduce plan details, usage visibility and subscription controls as the subscription system develops.",
      },
      {
        title: "Notifications and reminders",
        description:
          "Explore useful reminders for budgets, goals and recurring financial activities.",
      },
    ],
  },
];

const principles = [
  {
    number: "01",
    title: "Useful before impressive",
    text: "Every improvement should solve a real personal finance problem, not simply add another screen.",
  },
  {
    number: "02",
    title: "Built around your records",
    text: "Insights and analysis should be based on the financial information users record in FinPilot.",
  },
  {
    number: "03",
    title: "Clear about what's available",
    text: "Planned ideas should remain clearly labelled until they are implemented and tested.",
  },
];

export default function Roadmap() {
  return (
    <main className="fp-roadmap-page">

      {/* HERO */}
      <section className="fp-roadmap-hero">
        <div className="fp-roadmap-orb fp-roadmap-orb-one" />
        <div className="fp-roadmap-orb fp-roadmap-orb-two" />

        <div className="fp-roadmap-hero-inner">
          <span className="fp-roadmap-eyebrow">
            <span className="fp-roadmap-eyebrow-dot" />
            THE FINPILOT ROADMAP
          </span>

          <h1>
            Better financial clarity.
            <br />
            <span>One improvement at a time.</span>
          </h1>

          <p>
            FinPilot is being developed to make personal finance management
            more organised, insightful and practical. Explore the ideas
            shaping its next stages.
          </p>

          <div className="fp-roadmap-hero-actions">
            <a href="#roadmap-plans" className="fp-roadmap-primary-btn">
              Explore the roadmap <span>↓</span>
            </a>
            <Link to="/features" className="fp-roadmap-secondary-btn">
              Explore current features →
            </Link>
          </div>

          <div className="fp-roadmap-hero-footnote">
            <span>✦</span>
            A look at what we plan to build next
          </div>
        </div>

        <div className="fp-roadmap-decoration" aria-hidden="true">
          <div className="fp-roadmap-decoration-line" />
          <div className="fp-roadmap-decoration-node">FP</div>
          <div className="fp-roadmap-decoration-line" />
        </div>
      </section>

      {/* INTRODUCTION */}
      <section className="fp-roadmap-intro">
        <div className="fp-roadmap-container fp-roadmap-intro-grid">
          <div>
            <span className="fp-roadmap-kicker">LOOKING AHEAD</span>
            <h2>
              Not just more features.
              <br />
              <span>Better financial experiences.</span>
            </h2>
          </div>

          <div className="fp-roadmap-intro-copy">
            <p>
              A useful finance application should do more than store
              transactions. It should help people understand their
              financial position, recognise patterns and plan their next
              steps.
            </p>
            <p>
              That's the direction behind the FinPilot roadmap. These are
              planned improvements and exploration areas, not a list of
              features that are already available.
            </p>
          </div>
        </div>
      </section>

      {/* ROADMAP CARDS */}
      <section
        className="fp-roadmap-content"
        id="roadmap-plans"
      >
        <div className="fp-roadmap-container">

          <div className="fp-roadmap-section-heading">
            <div>
              <span className="fp-roadmap-kicker">THE DEVELOPMENT PLAN</span>
              <h2>Where FinPilot is heading.</h2>
              <p>
                Four areas of planned development, each focused on
                improving a different part of personal finance management.
              </p>
            </div>

            <span className="fp-roadmap-plan-count">
              04 DEVELOPMENT AREAS
            </span>
          </div>

          <div className="fp-roadmap-groups">
            {roadmapGroups.map((group) => (
              <article
                className="fp-roadmap-group"
                key={group.id}
              >
                <div className="fp-roadmap-group-top">
                  <div className="fp-roadmap-group-number">
                    {group.id}
                  </div>

                  <div className="fp-roadmap-group-meta">
                    <span className="fp-roadmap-category">
                      {group.label}
                    </span>
                    <span className="fp-roadmap-status">
                      {group.status}
                    </span>
                  </div>
                </div>

                <div className="fp-roadmap-group-heading">
                  <div className="fp-roadmap-group-icon">
                    {group.icon}
                  </div>

                  <div>
                    <h3>{group.title}</h3>
                    <p>{group.description}</p>
                  </div>
                </div>

                <div className="fp-roadmap-feature-grid">
                  {group.features.map((feature, index) => (
                    <div
                      className="fp-roadmap-feature"
                      key={feature.title}
                    >
                      <span className="fp-roadmap-feature-index">
                        0{index + 1}
                      </span>
                      <div>
                        <h4>{feature.title}</h4>
                        <p>{feature.description}</p>
                      </div>
                      <span className="fp-roadmap-feature-arrow">↗</span>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>

          <div className="fp-roadmap-disclaimer">
            <span>ⓘ</span>
            <p>
              <strong>Roadmap note:</strong> These items represent planned
              development and ideas under consideration. Their scope,
              priority and availability may change. No release dates or
              delivery guarantees are being announced.
            </p>
          </div>
        </div>
      </section>

      {/* DEVELOPMENT PRINCIPLES */}
      <section className="fp-roadmap-principles">
        <div className="fp-roadmap-container">
          <div className="fp-roadmap-section-heading centered">
            <span className="fp-roadmap-kicker">OUR APPROACH</span>
            <h2>Progress with a purpose.</h2>
            <p>
              The goal is not to make FinPilot complicated.
              It is to make managing money easier to understand.
            </p>
          </div>

          <div className="fp-roadmap-principle-grid">
            {principles.map((item) => (
              <article
                className="fp-roadmap-principle"
                key={item.number}
              >
                <span>{item.number}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="fp-roadmap-bottom">
        <div className="fp-roadmap-bottom-inner">
          <span className="fp-roadmap-kicker">START WITH WHAT'S HERE</span>
          <h2>
            Your financial journey
            <br />
            starts today.
          </h2>
          <p>
            Explore the tools already available in FinPilot and start
            bringing your financial records together.
          </p>

          <div className="fp-roadmap-bottom-actions">
            <Link to="/features" className="fp-roadmap-primary-btn">
              Explore features →
            </Link>
            <Link to="/register" className="fp-roadmap-bottom-link">
              Create your account
            </Link>
          </div>
        </div>
      </section>

    </main>
  );
}
