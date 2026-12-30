import { Fragment, useState } from "react";
import { Link } from "react-router-dom";

const pricing = {
  monthly: {
    premium: 149,
    pro: 299,
    premiumNote: "Billed monthly",
    proNote: "Billed monthly",
  },
  yearly: {
    premium: 1490,
    pro: 2990,
    premiumNote: "Billed annually · Save ₹298",
    proNote: "Billed annually · Save ₹598",
  },
};

const plans = [
  {
    id: "free",
    name: "Free",
    eyebrow: "A GOOD PLACE TO START",
    description:
      "Build a clear picture of your money with essential tracking and planning tools.",
    price: "₹0",
    period: "forever",
    note: "No subscription required",
    button: "Get started free",
    buttonClass: "fp-free-button",
    featuresTitle: "Essential money management",
    features: [
      "Personal finance dashboard",
      "Multiple accounts and transactions",
      "Income and expense categories",
      "Budgets and savings goals",
      "Debt tracking",
      "Basic financial analytics",
      "CSV transaction import",
      "Essential reports and data export",
    ],
  },
  {
    id: "premium",
    name: "Premium",
    eyebrow: "FOR DEEPER FINANCIAL CLARITY",
    description:
      "Go beyond tracking. Understand your habits and make more informed financial decisions.",
    button: "Explore Premium",
    buttonClass: "fp-premium-button",
    popular: true,
    featuresTitle: "Everything in Free, plus",
    features: [
      "Advanced financial analytics",
      "Detailed financial reports",
      "Deeper budget insights",
      "Enhanced Financial Health analysis",
      "Expanded AI Insights usage",
      "Advanced financial tools",
      "More flexibility for data imports",
      "Priority feature access",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    eyebrow: "FOR ADVANCED MONEY MANAGEMENT",
    description:
      "Get the highest planned usage limits and a more comprehensive financial workspace.",
    button: "Explore Pro",
    buttonClass: "fp-pro-button",
    featuresTitle: "Everything in Premium, plus",
    features: [
      "Highest planned AI Insights allowance",
      "Extended financial analysis",
      "Advanced financial review summaries",
      "Expanded reporting capabilities",
      "Higher planned import limits",
      "Advanced planning tools",
      "More detailed financial comparisons",
      "Priority support (planned)",
    ],
  },
];

const comparison = [
  {
    group: "Money management",
    rows: [
      ["Dashboard and accounts", "Included", "Included", "Included"],
      ["Transactions and categories", "Included", "Included", "Included"],
      ["Budgets and savings goals", "Included", "Included", "Included"],
      ["Debt tracking", "Included", "Included", "Included"],
    ],
  },
  {
    group: "Analysis and reports",
    rows: [
      ["Basic analytics", "Included", "Included", "Included"],
      ["Advanced analytics", "—", "Planned", "Planned"],
      ["Detailed reports", "Essential", "Planned", "Planned"],
      ["Enhanced Health analysis", "Basic", "Planned", "Planned"],
    ],
  },
  {
    group: "AI and productivity",
    rows: [
      ["AI Insights", "Limited / availability dependent", "Expanded (planned)", "Highest planned limit"],
      ["CSV imports", "Available", "Expanded (planned)", "Higher planned limit"],
      ["Advanced financial tools", "Essential", "Planned", "Expanded (planned)"],
      ["Priority support", "—", "—", "Planned"],
    ],
  },
];

const faqs = [
  {
    q: "Can I use FinPilot for free?",
    a: "Yes. The Free plan is intended to provide essential personal finance management, including accounts, transactions, budgets, goals and basic analytics.",
  },
  {
    q: "What is the difference between Premium and Pro?",
    a: "Premium is planned for users who want deeper analytics, detailed reports and expanded AI usage. Pro is planned for users who need higher usage limits and a more comprehensive set of advanced tools.",
  },
  {
    q: "Are the displayed paid plans available to purchase now?",
    a: "No. Premium and Pro are proposed subscription plans. Subscription activation and payment processing have not yet been confirmed as available. The displayed prices are planned prices, not an active payment offer.",
  },
  {
    q: "Can I change or cancel my plan?",
    a: "Plan upgrades, downgrades and cancellation will be available once subscription management is implemented.",
  },
  {
    q: "Will I lose my financial records if my paid plan expires?",
    a: "FinPilot's intended approach is to retain your core financial records. Access to paid-plan features may change if a subscription expires. Exact subscription and data-retention rules will be published before paid plans launch.",
  },
  {
    q: "Does FinPilot connect to my bank or process UPI payments?",
    a: "No. FinPilot is a personal finance tracking and analysis application. It does not connect directly to banks, transfer money or process bank or UPI payments.",
  },
  {
    q: "Can I switch from monthly to yearly billing?",
    a: "Monthly and yearly billing options are planned for Premium and Pro. Billing changes will become available when subscriptions are launched.",
  },
];

function Check() {
  return <span className="fp-check" aria-hidden="true">✓</span>;
}

export default function Pricing() {
  const [billing, setBilling] = useState("monthly");
  const selectedPricing = pricing[billing];

  return (
    <main className="fp-pricing-page">
      {/* HERO */}
      <section className="fp-price-hero">
        <div className="fp-price-orb fp-price-orb-one" />
        <div className="fp-price-orb fp-price-orb-two" />

        <div className="fp-price-hero-content">
          <span className="fp-price-eyebrow">
            FINPILOT PLANS & PRICING
          </span>

          <h1>
            Clarity for every stage
            <br />
            of your <span>financial journey.</span>
          </h1>

          <p>
            Start with the essentials. Move to deeper insights and
            advanced tools when you are ready. Choose the plan that
            matches the way you manage your money.
          </p>

          <div className="fp-price-trust">
            <span><i /> Essential tools to get started</span>
            <span><i /> Transparent planned pricing</span>
            <span><i /> Your records stay yours</span>
          </div>

          <div className="fp-billing-area">
            <span className="fp-billing-caption">Choose your billing cycle</span>

            <div className="fp-billing-switch" role="group" aria-label="Billing cycle">
              <button
                type="button"
                className={billing === "monthly" ? "active" : ""}
                aria-pressed={billing === "monthly"}
                onClick={() => setBilling("monthly")}
              >
                Monthly
              </button>

              <button
                type="button"
                className={billing === "yearly" ? "active" : ""}
                aria-pressed={billing === "yearly"}
                onClick={() => setBilling("yearly")}
              >
                Yearly
                <span className="fp-save-label">Save up to ₹598</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* PRICING CARDS */}
      <section className="fp-pricing-section">
        <div className="fp-pricing-intro">
          <span className="fp-section-kicker">CHOOSE YOUR PLAN</span>
          <h2>One platform. Three ways to move forward.</h2>
          <p>
            Every plan is designed around better financial organisation.
            Choose the level of insight and capability you need.
          </p>
        </div>

        <div className="fp-pricing-grid">
          {plans.map((plan) => {
            const isPaid = plan.id !== "free";
            const price =
              plan.id === "free"
                ? "0"
                : selectedPricing[plan.id];

            const note =
              plan.id === "premium"
                ? selectedPricing.premiumNote
                : plan.id === "pro"
                  ? selectedPricing.proNote
                  : plan.note;

            return (
              <article
                key={plan.id}
                className={[
                  "fp-plan-card",
                  `fp-plan-${plan.id}`,
                  plan.popular ? "fp-plan-featured" : "",
                ].join(" ")}
              >
                {plan.popular && (
                  <div className="fp-premium-badge">
                    MOST POPULAR
                  </div>
                )}

                {plan.id === "pro" && (
                  <div className="fp-pro-badge">
                    ADVANCED PLAN
                  </div>
                )}

                <div className="fp-plan-top">
                  <span className="fp-plan-label">{plan.eyebrow}</span>
                  <h3>{plan.name}</h3>
                  <p>{plan.description}</p>
                </div>

                <div className="fp-plan-price">
                  <strong>
                    ₹{Number(price).toLocaleString("en-IN")}
                  </strong>
                  <span>
                    {plan.id === "free"
                      ? "/ forever"
                      : billing === "monthly"
                        ? "/ month"
                        : "/ year"}
                  </span>
                </div>

                <p className="fp-billing-note">{note}</p>

                {isPaid && (
                  <p className="fp-plan-status">
                    <span /> Planned subscription
                  </p>
                )}

                <Link
                  to="/register"
                  className={`fp-plan-button ${plan.buttonClass}`}
                >
                  {plan.button}
                  <span aria-hidden="true">→</span>
                </Link>

                <div className="fp-plan-divider" />

                <h4>{plan.featuresTitle}</h4>

                <ul className="fp-plan-features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {isPaid && (
                  <p className="fp-plan-disclaimer">
                    Planned features and limits are subject to final
                    implementation. This plan cannot currently be purchased.
                  </p>
                )}
              </article>
            );
          })}
        </div>

        <p className="fp-pricing-footnote">
          Prices are proposed launch prices in Indian Rupees (INR).
          Paid subscriptions and payment processing are not currently
          available.
        </p>
      </section>

      {/* PLAN COMPARISON */}
      <section className="fp-comparison-section">
        <div className="fp-comparison-heading">
          <span className="fp-section-kicker">COMPARE THE PLANS</span>
          <h2>Know exactly what each plan is designed for.</h2>
          <p>
            Compare the planned differences before choosing your
            preferred level of financial management.
          </p>
        </div>

        <div className="fp-comparison-wrap">
          <table className="fp-comparison-table">
            <thead>
              <tr>
                <th scope="col">Features</th>
                <th scope="col">Free</th>
                <th scope="col">Premium</th>
                <th scope="col">Pro</th>
              </tr>
            </thead>

            <tbody>
                {comparison.map((section) => (
                    <Fragment key={section.group}>
                    <tr className="fp-comparison-group">
                        <th colSpan="4" scope="colgroup">
                        {section.group}
                        </th>
                    </tr>

                    {section.rows.map((row) => (
                        <tr key={row[0]}>
                        <th scope="row">{row[0]}</th>

                        {row.slice(1).map((value, index) => (
                            <td key={`${row[0]}-${index}`}>
                            {value === "Included" ? (
                                <span className="fp-table-included">
                                <Check /> Included
                                </span>
                            ) : (
                                value
                            )}
                            </td>
                        ))}
                        </tr>
                    ))}
                    </Fragment>
                ))} 
            </tbody>
          </table>
        </div>

        <p className="fp-comparison-note">
          Comparison describes the current Free offering and proposed
          paid-plan direction. Planned items are not promises of
          immediate availability.
        </p>
      </section>

      {/* VALUE SECTION */}
      <section className="fp-value-section">
        <div className="fp-value-heading">
          <span className="fp-section-kicker">WHY FINPILOT?</span>
          <h2>More than recording numbers.</h2>
          <p>
            FinPilot brings your financial records together and helps
            turn them into information you can understand.
          </p>
        </div>

        <div className="fp-value-grid">
          <article className="fp-value-card">
            <span className="fp-value-icon">01</span>
            <h3>See the complete picture</h3>
            <p>
              Organise accounts, income, expenses, budgets and goals
              in one personal finance workspace.
            </p>
          </article>

          <article className="fp-value-card">
            <span className="fp-value-icon">02</span>
            <h3>Understand your patterns</h3>
            <p>
              Use analytics and calculated financial indicators to
              understand where your money goes.
            </p>
          </article>

          <article className="fp-value-card">
            <span className="fp-value-icon">03</span>
            <h3>Make informed decisions</h3>
            <p>
              Review your financial information and use AI-generated
              explanations as an additional perspective.
            </p>
          </article>
        </div>
      </section>

      {/* FAQ */}
      <section className="fp-pricing-faq">
        <div className="fp-pricing-faq-heading">
          <span className="fp-section-kicker">FREQUENTLY ASKED QUESTIONS</span>
          <h2>Pricing, made clear.</h2>
          <p>
            A few important details about FinPilot plans and subscriptions.
          </p>
        </div>

        <div className="fp-pricing-faq-list">
          {faqs.map((faq) => (
            <details key={faq.q} className="fp-pricing-faq-item">
              <summary>{faq.q}</summary>
              <p>{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="fp-pricing-cta">
        <span className="fp-cta-kicker">YOUR FINANCES. YOUR DIRECTION.</span>
        <h2>Start with clarity. Grow with confidence.</h2>
        <p>
          Bring your financial records together and take the first step
          towards better money management.
        </p>
        <Link to="/register" className="fp-plan-button fp-premium-button">
          Start with FinPilot <span aria-hidden="true">→</span>
        </Link>
        <small>Start with the Free plan. No paid subscription required.</small>
      </section>
    </main>
  );
}