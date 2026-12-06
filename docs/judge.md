# Judge Brief: Sunway Cybersecurity Club × Kiro Cybersecurity Hackathon 2026

**Event:** Sun 6 Dec 2026, 8:00 AM – 6:30 PM · Thinker Space, FET Building, Sunway University
**Format:** Pick a cybersecurity problem → build a working app, website or tool with AI-assisted development in Kiro → every team goes through preliminary judging → top 5 pitch and demo live in the finals.

> ⚠️ This brief is based only on the judges' public LinkedIn profiles, so it's an educated guess. If the organisers publish a scoring rubric, follow the rubric first.

---

## TL;DR

| | Dr. Ahmad Sahban Rafsanjani | Dr. Kalai Anand Ratnam |
|---|---|---|
| **Lens** | Academic security researcher and educator | AWS cloud and agentic-AI architect |
| **Will ask** | "Does it actually work? Prove it." | "Could this run in production? Who pays for it?" |
| **Rewards** | Rigour, measured detection results, sound security design, privacy, creativity | Architecture, AWS + AI done well, scalability, business outcome |
| **Spots fast** | Weak feature engineering, blacklist-only detection, inflated accuracy | Toy demos with no path to production, LLM use without guardrails |

**What both will like:** a **working, defensive security tool** that has
1. a **measured result** (accuracy, precision, false-positive rate on a named dataset),
2. an **AI or agentic component on AWS, visibly built with Kiro**, and
3. a clear story about **who uses it and what it saves them**.

---

## Judge 1: Dr. Ahmad Sahban Rafsanjani

**Role:** Senior Lecturer and BCNS Programme Leader at Sunway University. CEH, CHFI and Certified EC-Council Instructor. **Advisor to the Sunway Cybersecurity Club, the host club**, so he knows this event and its standards well.

### What his background shows

| Evidence | What it means for you |
|---|---|
| **PhD (UTM, 2022):** framework that detects malicious URLs using **39 feature classes** (blacklist, lexical, host-based, content-based) with priority coefficients. **98.95% accuracy** | Phishing and URL detection is *his* field. He will know right away if a project is shallow. |
| **QsecR paper (IEEE 2023):** secure, **privacy-friendly Android QR scanner**, tested on **4,000 real URLs from URLhaus + PhishTank**, compared against existing scanners. 93.50% accuracy, 93.80% precision, **least-privilege permissions** | He values a **real dataset**, a **baseline comparison**, **precision as well as accuracy**, and **privacy by design**. He has also said blacklist-only detection is weak against new sites. |
| **Master's:** hybrid cryptography (best result: ECC + AES-128 for speed and security) | He's comfortable with crypto and will ask why you chose a particular algorithm. |
| Teaches **CEH, CHFI, network security, IoT networking and security**, and advanced computer security | Ethical hacking, digital forensics, network and IoT security are all familiar ground for him. |
| Supervises postgraduate work in **cybersecurity, blockchain, network security** | Expect research-style questions about novelty and the gap you're filling. |
| Won the **EC-Council Instructor Circle of Excellence 2026**; posts credit his students | He cares about student growth. Talking honestly about what your team learned will go over well. |
| Reposts a colleague's **post-quantum cryptography** work | PQC and crypto-agility ideas will interest him. |

### What he'll reward
- **Creative ideas:** he likes creative work too, so a fresh angle or inventive demo helps, as long as the core is rigorous.
- A **clear problem statement** plus the **gap in existing tools** ("current scanners rely on blacklists, so they miss zero-day phishing domains").
- **Evaluation:** a named dataset, train/test split, accuracy, precision, recall or FP rate, and a comparison with a baseline or existing tool.
- **Feature-level thinking:** being able to say *which signals* your detector uses and why.
- **Privacy and least privilege:** minimal permissions, no unnecessary data collection, local processing where possible.
- **Sound security fundamentals:** input validation, no hard-coded secrets, proper crypto choices.

### What he'll mark down
- A thin wrapper around VirusTotal or GPT with no logic of your own.
- Blacklist-only detection.
- Claims of "99% / 100% accuracy" on 20 hand-picked samples.
- Offensive tools without an ethical frame (authorisation, lab-only targets, responsible use).
- Tools that request excessive permissions or quietly collect user data.

### Questions he's likely to ask
- "How did you evaluate this? What dataset? How big?"
- "What's your false-positive rate? What happens to a legitimate site that looks suspicious?"
- "How does it handle a domain registered an hour ago?"
- "Which features matter most?"
- "How is this better than [existing tool]?"
- "What data do you collect from the user, and where does it go?"

---

## Judge 2: Dr. Kalai Anand Ratnam

**Role:** Senior Solutions Architect at **AWS** (Kuala Lumpur), 13× AWS certified, 15+ years' experience. Describes his focus as "Shaping the Future of Agentic AI on AWS." He works with organisations to take Data, ML, GenAI and Agentic AI from experiment to production.

### What his background shows

| Evidence | What it means for you |
|---|---|
| Headline and About section: **agentic AI**, moving customers **"from experimentation to production-ready"**, **measurable business outcomes**, **reduced operational costs** | Talk in outcomes ("cuts triage time from 20 minutes to 2"), not just features. |
| Pinned post: *"What's your biggest barrier to adopting agentic architectures?"* | He's actively thinking about **why agents don't reach production**. Security and trust are major reasons. A project that makes agents *safe* speaks directly to that question. |
| Led a **re:Invent 2025 lab (TNC206)** on lakehouse architecture with SageMaker Unified Studio for 112 builders: integration, **governance**, unified data flow | He likes clean **architecture diagrams**, data pipelines and governance. |
| Recent reposts: **Kiro** (bonus credits, VR demo), **AWS Quick**, Amazon's open-weight frontier model on **Bedrock**, Swami Sivasubramanian's keynote on getting **AI agents to production**, Claude on **AWS AI Factories** (data stays on-premises), Disney animatronics built on **Bedrock + Kiro** | Kiro and Bedrock are what he follows and promotes. **Data sovereignty** and **agents in production** are live topics for him. |
| AWS Skills Profile covers "AI, Data, **Security** & cloud" | Security on AWS (IAM, least privilege, governance) is part of his skill set. |
| "Bridging Ancient Wisdom & Modern Tech", Everest Base Camp post about preparation and team resilience | He responds to story, teamwork and resilience. A short honest "what broke and how we recovered" moment can work in the pitch. |

### What he'll reward
- **Good use of Kiro:** show your **specs** (requirements → design → tasks), steering files or agent hooks, not just autocomplete. The event is co-run with Kiro, so this matters.
- **A clear AWS architecture:** one clean diagram (e.g. API Gateway → Lambda → Bedrock / Bedrock Agents → DynamoDB / S3, with CloudWatch).
- **Agentic design with guardrails:** tool use, a human in the loop for risky actions, Bedrock Guardrails, logging and auditability.
- **A path to production:** scaling, cost per 1,000 requests, IAM least privilege, monitoring, and what you'd build next.
- **A business case:** who the customer is (SOC analyst, SME owner, university IT) and what it saves them.

### What he'll mark down
- "We added an LLM" with no reason for it.
- No architecture or deployment story; it only runs on localhost.
- Agents that take destructive actions with no approval step or guardrails.
- Hard-coded AWS keys or `AdministratorAccess` everywhere.
- Ignoring cost and latency.

### Questions he's likely to ask
- "Walk me through the architecture. Why these services?"
- "What happens when the model is wrong? Is there a human in the loop?"
- "How would this scale to 10,000 users? What would it cost?"
- "Who's the customer, and what does this save them?"
- "How did Kiro change the way you built this?"
- "What's the roadmap from this prototype to production?"

---

## Where they overlap

```
        AHMAD                          KALAI
  rigour · detection        ┌───────────────────────┐   agentic AI · AWS
  datasets · privacy        │   WORKING DEFENSIVE    │   production · cost
  forensics · network/IoT   │   TOOL + REAL METRICS  │   architecture · Kiro
  crypto · CEH/CHFI         │   + AGENT ON BEDROCK   │   business outcome
                            │   + BUILT WITH KIRO    │
                            └───────────────────────┘
```

---

## Project ideas ranked by judge fit

| # | Idea | Ahmad | Kalai | Notes |
|---|---|---|---|---|
| 1 | **Agent Firewall:** a guard layer that detects prompt injection and blocks unsafe tool calls for AI agents (scores inputs, enforces tool allow-lists, logs every decision) | ★★★★☆ | ★★★★★ | Answers Kalai's own "barrier to agentic adoption" question. Ahmad can judge it with an attack test suite (X injection prompts → Y% blocked, Z% false positives). Fresh topic, so it should stand out. |
| 2 | **Quishing / phishing triage agent:** scan a QR code, URL or email → feature-based detector (lexical + host + content) → Bedrock agent explains the verdict in plain language → user or SOC action | ★★★★★ | ★★★★☆ | This is Ahmad's PhD topic, so **high risk, high reward**. Go deep: use real features, test on a PhishTank/URLhaus sample, report precision and FP rate, compare with a blacklist baseline. Expect several other teams to pick phishing, so you need to be clearly better. |
| 3 | **Forensic log investigator (CHFI angle):** upload logs or a PCAP → build a timeline → agent flags indicators of compromise (IOCs) → produce a report with **SHA-256 hashes for chain of custody** | ★★★★★ | ★★★★☆ | Uses forensics he teaches, plus an agent for SOC productivity. The evidence-integrity hashing is a detail he'll notice. |
| 4 | **IaC / AWS misconfiguration scanner:** scan Terraform or CloudFormation for public S3 buckets, wildcard IAM and open security groups → Kiro hook or agent proposes the fix | ★★★☆☆ | ★★★★★ | Closest to Kalai's day-to-day work. Add severity scoring and measured detection on seeded misconfigurations to win Ahmad over. |
| 5 | **IoT / home-network anomaly detector:** lightweight traffic profiling flags new or rogue devices and unusual flows, with an agent summarising alerts | ★★★★☆ | ★★★☆☆ | Ties to the IoT security he teaches. Needs a convincing demo dataset. |
| 6 | **Crypto-agility / PQC readiness scanner:** finds RSA, ECC and other quantum-vulnerable crypto in a codebase and maps each to NIST PQC replacements (ML-KEM, ML-DSA) | ★★★★☆ | ★★★☆☆ | A niche that stands out. Links to Ahmad's crypto background and to PQC research by his Sunway colleagues. |

---

## Pitch playbook (finals, top 5)

1. **Hook (15s):** a real incident or statistic, plus who gets hurt.
2. **Gap (20s):** why current tools fail (blacklists, manual triage, no guardrails).
3. **Live demo (90s):** show **one malicious case and one benign case**. Showing the benign one proves you've thought about false positives.
4. **Results (30s):** one slide of numbers: dataset, size, accuracy / precision / FP rate, compared with a baseline. *(for Ahmad)*
5. **Architecture (30s):** one diagram with the AWS services, the agent, and where the guardrails and human approval sit. *(for Kalai)*
6. **Built with Kiro (20s):** show the spec or a hook and explain how it sped you up.
7. **Path to production (20s):** cost estimate, scaling, next three features, target user.
8. **Close (10s):** one line on the impact.

## Demo checklist
- [ ] Rehearse the core flow at least twice, and have a **backup screen recording**
- [ ] One malicious example **and** one benign example
- [ ] Named dataset with real numbers (no 100% claims)
- [ ] Architecture diagram on a single slide
- [ ] Kiro specs, steering or hooks ready to show
- [ ] No hard-coded secrets in the repo; IAM roles scoped to least privilege
- [ ] Privacy note: what data you collect, where it goes, how long you keep it
- [ ] Human-in-the-loop step for any action the agent takes
- [ ] README with setup steps, because preliminary judging may only look at your repo and demo
- [ ] If anything offensive is involved: authorised lab targets only, with a clear ethical framing

## Red flags to avoid
- An API wrapper with no detection logic of your own
- "AI-powered" with no evaluation
- Inflated accuracy on a tiny or cherry-picked sample
- A polished UI over a core that doesn't work
- An agent that can delete or modify things with no approval step
- Running only on localhost with no deployment story
