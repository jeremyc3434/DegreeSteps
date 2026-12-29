/* Release contracts for the full visual refresh. No browser, network, account
 * data, git history or ignored fixture is needed to run these checks in CI. */
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=__dirname,dist=path.join(root,'dist'),origin='https://degreesteps.com';
const retainedPages=[
  "about/index.html",
  "account.html",
  "admin.html",
  "audit.html",
  "blog/community-transfer-evidence/index.html",
  "blog/earn-credit-before-enrolling/index.html",
  "blog/graduate-acceleration-is-different/index.html",
  "blog/index.html",
  "blog/plan-subscriptions-before-paying/index.html",
  "blog/switching-majors-with-transfer-credit/index.html",
  "blog/what-a-75-percent-transfer-limit-means/index.html",
  "community.html",
  "compare-plans.html",
  "compare/index.html",
  "courses.html",
  "coverage.html",
  "credit-sources/actfl/index.html",
  "credit-sources/aleks/index.html",
  "credit-sources/asu-ulc/index.html",
  "credit-sources/christian-leaders/index.html",
  "credit-sources/clep/index.html",
  "credit-sources/coopersmith/index.html",
  "credit-sources/coursera-certificates/index.html",
  "credit-sources/cpa-credits/index.html",
  "credit-sources/csm/index.html",
  "credit-sources/davar/index.html",
  "credit-sources/dsst/index.html",
  "credit-sources/fema/index.html",
  "credit-sources/google-certificates/index.html",
  "credit-sources/index.html",
  "credit-sources/lawshelf/index.html",
  "credit-sources/microsoft-exams/index.html",
  "credit-sources/military-jst/index.html",
  "credit-sources/modern-states/index.html",
  "credit-sources/onlinedegree/index.html",
  "credit-sources/outlier/index.html",
  "credit-sources/portage/index.html",
  "credit-sources/saylor/index.html",
  "credit-sources/sophia/index.html",
  "credit-sources/straighterline/index.html",
  "credit-sources/study-com/index.html",
  "credit-sources/tecep/index.html",
  "credit-sources/teex/index.html",
  "credit-sources/tel/index.html",
  "credit-sources/total-testing/index.html",
  "credit-sources/uexcel/index.html",
  "credit-sources/upi-study/index.html",
  "credit-sources/westcott/index.html",
  "degree-audit.html",
  "faq/index.html",
  "guided.html",
  "guides/ace-nccrs-and-accreditation/index.html",
  "guides/compare-transfer-credit-sources/index.html",
  "guides/degree-audit-and-what-if/index.html",
  "guides/finish-faster-without-wasting-credit/index.html",
  "guides/how-transfer-credit-works/index.html",
  "guides/index.html",
  "guides/military-credit-jst-ccaf/index.html",
  "guides/organize-transcripts-and-credits/index.html",
  "guides/transfer-credit-for-campus-degrees/index.html",
  "how-it-works/index.html",
  "import-courses.html",
  "index.html",
  "library.html",
  "plan.html",
  "portal.html",
  "privacy/index.html",
  "programs.html",
  "request-plan.html",
  "resources/index.html",
  "school.html",
  "schools/charter-oak-state-college/index.html",
  "schools/east-texas-aandm-university/index.html",
  "schools/index.html",
  "schools/liberty-university/index.html",
  "schools/pierpont-community-and-technical-college/index.html",
  "schools/purdue-global/index.html",
  "schools/south-college/index.html",
  "schools/southern-new-hampshire-university/index.html",
  "schools/thomas-edison-state-university/index.html",
  "schools/university-of-maine-at-presque-isle/index.html",
  "schools/western-governors-university/index.html",
  "terms/index.html"
];
const workspaceContracts={
  "account.html": {
    "ids": [
      "account-main",
      "account-status",
      "account-error",
      "account-content"
    ],
    "fields": [],
    "scripts": [
      "audit-curriculum.js",
      "account-client.js",
      "account-return.js",
      "account.js",
      "app-shell.js",
      "workspace-access.js"
    ]
  },
  "admin.html": {
    "ids": [
      "admin-main",
      "admin-title",
      "admin-description",
      "admin-coverage-link",
      "admin-message",
      "admin-loading",
      "admin-ai-connection",
      "ai-connection-heading",
      "ai-connection-status",
      "ai-connection-summary",
      "ai-connection-message",
      "ai-storage-note",
      "ai-key-entry",
      "ai-key-summary",
      "ai-connection-form",
      "ai-api-key",
      "ai-key-help",
      "ai-connection-save",
      "ai-connection-test",
      "ai-connection-disconnect",
      "ai-connection-refresh",
      "ai-connection-limits",
      "ai-connection-details",
      "ai-connection-model",
      "admin-templates",
      "refresh-admin",
      "research-configuration",
      "admin-template-list",
      "admin-colleges",
      "college-create-form",
      "college-organizations",
      "college-workspace",
      "lead-organization",
      "refresh-leads",
      "college-lead-list",
      "admin-detail"
    ],
    "fields": [
      "apiKey",
      "name",
      "website"
    ],
    "scripts": [
      "account-client.js",
      "template-workspace-client.js",
      "admin.js",
      "app-shell.js"
    ]
  },
  "audit.html": {
    "ids": ["legacy-plan-handoff", "current-plan-link", "legacy-audit-redirect"],
    "fields": [],
    "scripts": []
  },
  "community.html": {
    "ids": [
      "nav-templates",
      "nav-community",
      "community-title",
      "community-signin",
      "new-community-plan",
      "community-app",
      "community-tab-templates",
      "community-tab-feed",
      "community-user-area",
      "community-toolbar",
      "community-status",
      "community-results",
      "community-featured",
      "community-feed",
      "community-empty",
      "community-detail",
      "publish-dialog",
      "close-publish",
      "publish-dialog-content",
      "thread-dialog",
      "close-thread",
      "thread-dialog-content"
    ],
    "fields": [],
    "scripts": [
      "account-return.js",
      "community-client.js",
      "verification.js",
      "program-catalog.js",
      "community-template-catalog.js",
      "community.js",
      "account-client.js",
      "app-shell.js"
    ]
  },
  "compare-plans.html": {
    "ids": [
      "comparison-app",
      "save-scenario-open",
      "comparison-status",
      "comparison-error",
      "comparison-intent",
      "comparison-intent-title",
      "comparison-intent-form",
      "comparison-goal",
      "comparison-level",
      "comparison-field",
      "comparison-modality",
      "comparison-advanced",
      "comparison-controls",
      "comparison-add",
      "compare-school",
      "compare-level",
      "compare-degree",
      "compare-slot",
      "compare-formats",
      "comparison-saved-versions",
      "comparison-priority-control",
      "compare-priority",
      "comparison-course-fit-note",
      "comparison-results",
      "comparison-courses",
      "comparison-library-info",
      "comparison-search",
      "comparison-filter",
      "comparison-candidate",
      "comparison-matrix",
      "comparison-coverage",
      "comparison-save",
      "comparison-save-form",
      "comparison-use",
      "comparison-use-content",
      "comparison-confirm-use"
    ],
    "fields": [
      "label"
    ],
    "scripts": [
      "planner.js",
      "guide-engine.js",
      "sheet-state.js",
      "journey-engine.js",
      "program-catalog.js",
      "audit-curriculum.js",
      "course-library-engine.js",
      "cost-engine.js",
      "savings-engine.js",
      "plan-comparison-engine.js",
      "account-client.js",
      "app-shell.js",
      "course-plan-view.js",
      "student-checklist.js",
      "comparison-runner.js",
      "compare-plans.js"
    ]
  },
  "courses.html": {
    "ids": [
      "courses-app",
      "courses-page-title",
      "courses-find-degrees",
      "courses-tab-all",
      "courses-tab-mine",
      "courses-saved-count",
      "courses-add-own",
      "course-search",
      "course-kind-field",
      "course-kind",
      "courses-filter-menu",
      "course-provider",
      "course-subject",
      "course-status-field",
      "course-status",
      "courses-results-count",
      "courses-clear-filters",
      "courses-status",
      "courses-error",
      "courses-results",
      "courses-more",
      "courses-coverage-summary",
      "courses-source-list",
      "course-details-dialog",
      "course-details-content",
      "course-status-dialog",
      "course-status-form",
      "course-status-title",
      "course-status-course",
      "course-status-progress",
      "course-status-source-note",
      "course-completion-date-field",
      "course-status-confirmation-field",
      "course-status-error",
      "course-status-review",
      "course-status-review-message",
      "course-status-current",
      "course-status-refresh",
      "course-status-unsaved",
      "course-status-unsaved-values",
      "course-status-save",
      "course-remove-dialog",
      "course-remove-title",
      "course-remove-name",
      "course-remove-confirm"
    ],
    "fields": [
      "provider",
      "code",
      "title",
      "credits",
      "creditSystem",
      "grade",
      "score",
      "completedOn",
      "clearEvaluations"
    ],
    "scripts": [
      "planner.js",
      "guide-engine.js",
      "sheet-state.js",
      "journey-engine.js",
      "course-library-engine.js",
      "account-client.js",
      "app-shell.js",
      "course-plan-view.js",
      "course-progress-labels.js",
      "courses.js"
    ]
  },
  "coverage.html": {
    "ids": [
      "coverage-main",
      "coverage-refresh",
      "coverage-message",
      "coverage-gate",
      "coverage-gate-heading",
      "coverage-gate-copy",
      "coverage-sign-in",
      "coverage-retry",
      "coverage-workspace",
      "coverage-summary",
      "coverage-snapshot",
      "coverage-programs-heading",
      "coverage-program-count",
      "coverage-filter-form",
      "coverage-search",
      "coverage-school",
      "coverage-status",
      "coverage-program-status",
      "coverage-program-list",
      "coverage-more",
      "coverage-queue-heading",
      "coverage-queue-status",
      "coverage-queue-list",
      "coverage-queue-retry",
      "coverage-detail"
    ],
    "fields": [
      "q",
      "school",
      "status"
    ],
    "scripts": [
      "account-client.js",
      "template-workspace-client.js",
      "coverage.js"
    ]
  },
  "degree-audit.html": {
    "ids": [
      "audit-app",
      "audit-message",
      "audit-directory-status",
      "audit-start",
      "audit-import-form",
      "audit-row-count",
      "audit-editor-rows",
      "audit-add-row",
      "audit-paste",
      "audit-template",
      "audit-file",
      "audit-csv",
      "audit-import-rows",
      "audit-import-status",
      "audit-save",
      "audit-save-status",
      "audit-review",
      "audit-degree-summary",
      "audit-back",
      "audit-preview-rows",
      "audit-total",
      "audit-confirm",
      "audit-build"
    ],
    "fields": [
      "programId",
      "school",
      "title",
      "level",
      "modality",
      "totalCredits",
      "creditSystem",
      "sourceUrl",
      "catalog",
      "institutionMinCredits",
      "upperMinCredits"
    ],
    "scripts": [
      "planner.js",
      "guide-engine.js",
      "sheet-state.js",
      "program-catalog.js",
      "audit-curriculum.js",
      "degree-audit.js"
    ]
  },
  "guided.html": {
    "ids": ["legacy-guided-handoff", "guided-quiz-link", "legacy-guided-redirect"],
    "fields": [],
    "scripts": []
  },
  "import-courses.html": {
    "ids": [
      "import-app",
      "step-upload",
      "step-review",
      "step-done",
      "import-status",
      "import-error",
      "import-start",
      "import-dropzone",
      "import-files",
      "import-files-panel",
      "import-add-files",
      "import-file-list",
      "import-cancel",
      "import-review",
      "import-review-title",
      "import-review-count",
      "import-select-valid",
      "import-skip-conflicts",
      "batch-provider",
      "batch-units",
      "batch-status",
      "import-fill-missing",
      "import-attention-only",
      "import-rows",
      "import-selection-count",
      "import-apply",
      "import-success",
      "import-success-title",
      "import-success-message",
      "import-next",
      "import-start-over",
      "import-column-guide",
      "import-template-help"
    ],
    "fields": [],
    "scripts": [
      "guide-engine.js",
      "sheet-state.js",
      "course-library-engine.js",
      "account-client.js",
      "app-shell.js",
      "record-import-engine.js",
      "course-import-workflow.js",
      "record-file-reader.js",
      "credit-import.js",
      "course-progress-labels.js",
      "import-courses.js"
    ]
  },
  "library.html": {
    "ids": [
      "explore",
      "search",
      "level",
      "format",
      "sort",
      "count",
      "cards",
      "compare",
      "workspace",
      "destination",
      "goal",
      "required",
      "units",
      "creditform",
      "course",
      "source",
      "credits",
      "status",
      "inventory",
      "import",
      "priority",
      "rate",
      "fees",
      "pace",
      "planned",
      "summary",
      "tasks",
      "notes",
      "export",
      "print",
      "clear",
      "message",
      "learn"
    ],
    "fields": [],
    "scripts": [
      "account-client.js",
      "app-shell.js",
      "library.js"
    ]
  },
  "plan.html": {
    "ids": [
      "sheet-app",
      "sheet-status",
      "sheet-loading",
      "sheet-error",
      "sheet-workspace",
      "sheet-titlebar",
      "sheet-route",
      "sheet-summary",
      "sheet-savings",
      "sheet-next",
      "sheet-controls",
      "sheet-review-note",
      "sheet-toolbar",
      "sheet-scroll-help",
      "sheet-grid",
      "sheet-task-panel",
      "sheet-home",
      "sheet-footer",
      "sheet-context",
      "sheet-momentum",
      "sheet-dialog",
      "close-sheet-dialog",
      "sheet-dialog-savings",
      "sheet-dialog-content"
    ],
    "fields": [],
    "scripts": [
      "planner.js",
      "guide-engine.js",
      "account-return.js",
      "community-client.js",
      "verification.js",
      "credit-post.js",
      "sheet-state.js",
      "journey-engine.js",
      "program-catalog.js",
      "audit-curriculum.js",
      "program-opportunities.js",
      "cost-engine.js",
      "savings-engine.js",
      "plan-comparison-engine.js",
      "savings-tracker.js",
      "credit-import.js",
      "student-progress.js",
      "course-progress-labels.js",
      "plan-home.js",
      "course-plan-view.js",
      "plan-route.js",
      "student-checklist.js",
      "student-checklist-view.js",
      "cost-assumptions.js",
      "sheet.js",
      "account-client.js",
      "app-shell.js"
    ]
  },
  "portal.html": {
    "ids": [
      "portal-home-link",
      "portal-account-link",
      "portal-app",
      "portal-notice",
      "portal-loading",
      "portal-error",
      "portal-savings",
      "portal-content",
      "portal-saved"
    ],
    "fields": [],
    "scripts": [
      "planner.js",
      "guide-engine.js",
      "sheet-state.js",
      "journey-engine.js",
      "program-catalog.js",
      "audit-curriculum.js",
      "program-opportunities.js",
      "cost-engine.js",
      "savings-engine.js",
      "savings-tracker.js",
      "account-return.js",
      "community-client.js",
      "account-client.js",
      "student-progress.js",
      "plan-home.js",
      "course-plan-view.js",
      "plan-comparison-engine.js",
      "comparison-runner.js",
      "portal.js",
      "app-shell.js"
    ]
  },
  "programs.html": {
    "ids": [
      "program-app",
      "program-filters",
      "program-search",
      "program-school",
      "program-level",
      "program-credit",
      "program-count",
      "program-error",
      "program-college-tip",
      "program-results",
      "program-more",
      "program-coverage",
      "program-dialog",
      "program-dialog-close",
      "program-dialog-content"
    ],
    "fields": [],
    "scripts": [
      "program-catalog.js",
      "program-opportunities.js",
      "account-client.js",
      "programs.js",
      "app-shell.js"
    ]
  },
  "request-plan.html": {
    "ids": [
      "request-main",
      "request-intro",
      "request-entry",
      "degree-request-form",
      "request-heading",
      "degree-url",
      "request-submit",
      "degree-url-help",
      "request-account-note",
      "request-message",
      "request-progress",
      "research-stage-label",
      "research-stage-detail",
      "research-progress-counts",
      "research-elapsed",
      "request-result",
      "request-history-panel",
      "request-history-count",
      "requests-heading",
      "refresh-requests",
      "request-history",
      "request-alternatives"
    ],
    "fields": [
      "url"
    ],
    "scripts": [
      "sheet-state.js",
      "program-catalog.js",
      "audit-curriculum.js",
      "planner.js",
      "account-client.js",
      "template-workspace-client.js",
      "request-plan.js",
      "app-shell.js"
    ]
  },
  "school.html": {
    "ids": [
      "school-app",
      "school-status",
      "school-content"
    ],
    "fields": [],
    "scripts": [
      "program-catalog.js",
      "community-template-catalog.js",
      "school-insights-engine.js",
      "account-return.js",
      "community-client.js",
      "school.js",
      "account-client.js",
      "app-shell.js"
    ]
  }
};
const searchContracts={
  "about/index.html": "472f9cbe1e54e528fd198313e2e115dee6616732d5b7010eb09c2d683eb94d2f",
  "blog/community-transfer-evidence/index.html": "9008b4a5c62fd837b621ca522d89d9920f3cb2f2d8867e0d064f36dffec4dc77",
  "blog/earn-credit-before-enrolling/index.html": "b17ab3ae3186b3cdf6d22faec872586ada4ea827883199230f3bcb4917649253",
  "blog/graduate-acceleration-is-different/index.html": "2690474b66e09ec96c671a229a4cab084f8d33d58c923465f276dd4e06966a93",
  "blog/index.html": "5de55aae2cd2e2cd838f0f0d45dcc99ccc700e2022b04b6607f7d95bda12f1c4",
  "blog/plan-subscriptions-before-paying/index.html": "41f843b1cd816a1ab5ac76db870b9944ca743c348a105b6f53b2b7b7c1601a9b",
  "blog/switching-majors-with-transfer-credit/index.html": "07ef194cffa7c421241ced516f8066e3780808107d2ff693de6387c09fc67bbd",
  // The reviewed Liberty examples intentionally update this article's title and
  // search description; its existing canonical and public route remain intact.
  "blog/what-a-75-percent-transfer-limit-means/index.html": "0b24c477923f63f0bbf6e9b309b770ad4be99f6f940d051b642dcc2ba77cbfd8",
  "compare/index.html": "89778633723b21b49dff4fa891d65509771bc54bef0a3e23ffcfa40ec46afd66",
  "credit-sources/actfl/index.html": "eba5be166b481f21bb6e9364d377d5f1a94fdfee27ae5beaebce149f0c4e6e49",
  "credit-sources/aleks/index.html": "2cbac486e0d56f5cfeb04e4a28d217456984efb85f6f78795a134ed98e694b47",
  // Reviewed ASU enrollment and credit-choice summary; canonical and title remain unchanged.
  "credit-sources/asu-ulc/index.html": "e1cd053917757284bdd5cbe46af9571516353552c71d0888465ca0f8e08700ac",
  // The reviewed LES admission/transcript distinction intentionally corrects this description.
  "credit-sources/christian-leaders/index.html": "a1e0ac734be2f5bd8b1c9198a3be7f47040c3f5f007ffefd11aad5a571d65bc2",
  "credit-sources/clep/index.html": "d0eebd468d4e2001cb0714d7739012ecb33a78681e3d6e10d02c5b4919934f7c",
  "credit-sources/coopersmith/index.html": "01439d8823679121c8703df4be2b9289e380f08ae6fba8d06f4b9dbf1e4e4b74",
  "credit-sources/coursera-certificates/index.html": "3f99183fa2cfb0001bb2517159b0dc0ed73791d6b01e0751de63e8f2cf6561c5",
  "credit-sources/cpa-credits/index.html": "8ec2e6c1742f1d540940d0018145bbdb6d5783009245c5d631fb4c2a89b99019",
  "credit-sources/csm/index.html": "ee1c084bf3e47a30ff02fbfed48afb5f825945daf135b1dea772afd8b2c4bf9f",
  "credit-sources/davar/index.html": "cc12a8f8fb137b8b2654fea97244eeee31ee4d471476f6203e534bbb8b6aa9e9",
  "credit-sources/dsst/index.html": "6b379ef9261a866f1f6a3edc0303e83c3fdfd673338bc99b9805cd8e4a3a6446",
  "credit-sources/fema/index.html": "3aba0410c902f53bbc6a82f7f71d1677f435daead3f53fcd1ccc0566eca57b29",
  // Issue #56 deliberately corrects the ACE-window description. The canonical
  // and title remain unchanged; every other retained search hash is preserved.
  "credit-sources/google-certificates/index.html": "a3ebd7294e24ae10ae231a33a3477b6961720187ae93601d83e3130e16f6dcce",
  "credit-sources/index.html": "c8633d10ae2a0b1c8c2390be58945349f11e443d7d98406840d41b700ceb7cb2",
  "credit-sources/lawshelf/index.html": "40571b394672c0745f3eec5ce0d45c9ba23596c793632294eee4540a57d1a2be",
  "credit-sources/microsoft-exams/index.html": "785ec933925df288ff2805510acadd76d7f22fbb3bf984708fc14dc1ef13d4bb",
  "credit-sources/military-jst/index.html": "a55b16d79c8f10667c0319ed82cd385621246db8d6a55136e63b714e60e07f36",
  "credit-sources/modern-states/index.html": "8b32c37a2bd7304eebbdd66dd727f87884e2ce4d739556e133e7f54d8f38e7d3",
  "credit-sources/onlinedegree/index.html": "060fd45c7c4eacc206a3f31737fac9164bda327cfc9802281ec5a0272093bac2",
  "credit-sources/outlier/index.html": "d43ab04256a521c7d1a888db57331e73a4fe8a05cba17c1f8156f8b0e007f6c3",
  "credit-sources/portage/index.html": "bd4ae0ff362d4ecfd78beb2a2820b856afc550eaaf683773e74f7f2a55e253ea",
  "credit-sources/saylor/index.html": "c5d7777868146bd28a089d74a6d57e86d054ee3fd0c2458558602c7f3a11fb9c",
  "credit-sources/sophia/index.html": "d01874ae1594f05479613d9df71c61362359d9fbf9b07a55811228dd36f2e057",
  "credit-sources/straighterline/index.html": "6434aa54e5f52a6ad92a99e415df6a4810e78f394e1da6082a0680826702a0fb",
  "credit-sources/study-com/index.html": "ed48d7ef37ea4c8a6fdb82a282d154271dbdb940a07332f27f3325020b8ec8b5",
  "credit-sources/tecep/index.html": "a9dd36c38dd91d1d6547b14276a522d9de503b3d182da0c06cf5f4ba7f755ba3",
  // The description trim now ends on a full clause ("...remain earnable." instead of "...remain earnable for.").
  "credit-sources/teex/index.html": "c217f4ff0c3f23c0404ede11bcdde75011287ba3999afcb2b4b88c80e68426dc",
  "credit-sources/tel/index.html": "2aa37f9bb9641a141cf6b5798f3e261ea47800b3d08483146b6b673d3dd57d6f",
  "credit-sources/total-testing/index.html": "8b145ae05973d570dfaa2a43d0360a36f6d755ae242b6db396bb48f0c80af65e",
  "credit-sources/uexcel/index.html": "d3a179a20394b4822488b6f9b5efd32cf41ace5f4267063e227b4513cb6ceb36",
  "credit-sources/upi-study/index.html": "619b6b9344ea6d0ba1f14ddf5100e3507399362280cca188c8856f14ea9b8e0a",
  "credit-sources/westcott/index.html": "923fc36d00a2c479e2d1beebe2255fb55d71581866d6f71ecd996c81808a2368",
  "faq/index.html": "4e48328dc6b8be69b1cf5481b650011dc3bc3adf6d94a06e6e5b20559104c2ee",
  "guides/ace-nccrs-and-accreditation/index.html": "8915de1371976f2bbb022b8dddddc413aba2d850e81289197db7b44459737885",
  "guides/compare-transfer-credit-sources/index.html": "91aafdc20ee436ea65588aa5b90a628d4577b5e111f9b3060df894d82573aae8",
  "guides/degree-audit-and-what-if/index.html": "e9a1d2cb23558a89112ece433a0e48a4d5bcfdd5d3cff29bd7629b43c3486335",
  "guides/finish-faster-without-wasting-credit/index.html": "92f6f8ae02e503cee15251786fc32c5011add596cedf83a98e1312aff45fa680",
  "guides/how-transfer-credit-works/index.html": "39c83e7cb224941e3c5c4f726926e4694e1edc2854fca4015b27b5bcff117f7f",
  "guides/index.html": "8d2895d79a8b5770d24439c425cb72d8b229cdba6538a6c33d8cc73db0a246b5",
  "guides/military-credit-jst-ccaf/index.html": "3d923aa45aa470bdcec4258f046ce811af4ce13e17f90bf2eed477d5bfa113fb",
  "guides/organize-transcripts-and-credits/index.html": "13b315282fa75d940328ee014835b5268629b3db3806409f92980ee8bc96ef0f",
  "guides/transfer-credit-for-campus-degrees/index.html": "eee3f4a629418f4a7ef79df41afdb55fc573d136e691988081446a7fced4c909",
  "how-it-works/index.html": "edd7a9f2f104e5fb46c2eec11bb29455b9ee60f5fac3b037f69f012cd05f5a15",
  "index.html": "37002fc34a1f2658a8c2bc71e4255c3c410465a57f8a432eb8729f68f63ba51f",
  "privacy/index.html": "71613ce8b934cf7cf999d2287d08675c59a3a3cde0866216ce8b4b3d7e5620c9",
  "programs.html": "2f1bf6fc87f5bb4db8d2022b2a862964ea03b39c51b529eff49bde1d074b1edc",
  "resources/index.html": "c95e1249b012561d5f5d3d29b088482ff635057576023e775ff65408553446ba",
  "schools/charter-oak-state-college/index.html": "1674e7936ea80405bd5d46b1570bc991e35f8f6bb0cdbb2cfe65d201ed24a6b5",
  // Search copy refresh (GRO-38): title/description now lead with the page's own cost and transfer facts; canonical unchanged.
  "schools/east-texas-aandm-university/index.html": "675e3c46fab83885f055be3f514851c814ed13ba3d7fd276b0cc222175453335",
  "schools/index.html": "5f12c6f6f35160f602482287f0a6053abfe4b369895a0625f8cb255212f4a797",
  "schools/liberty-university/index.html": "12f10e01f6c955339d7619b90d92369d2f85df6037f513472f9cdce860d0dfa6",
  "schools/pierpont-community-and-technical-college/index.html": "48bbbdb0e1f955570bc46297ee056e507e97832f1f7c7af25a41afa54f1505ce",
  // Search copy refresh (GRO-38): title/description now lead with the page's own cost and transfer facts; canonical unchanged.
  "schools/purdue-global/index.html": "b2abc141e5a75c015be80edfd2ca0434f9e2ea0dc9206876be3675ede65cb52c",
  // Search copy refresh (GRO-38): title/description now lead with the page's own cost and transfer facts; canonical unchanged.
  "schools/south-college/index.html": "1d27835bf0bb44ce263537617c8b010944148365d719b44a6a7595d70c42f796",
  "schools/southern-new-hampshire-university/index.html": "0ac14fb5de98a162d7b58539ff7c726730ac75c72deccbb8f476ed7c92255f7f",
  "schools/thomas-edison-state-university/index.html": "a8dfa27c8b087f7424073e5c289542ef00bce31874387fa278b49b237fbb215a",
  "schools/university-of-maine-at-presque-isle/index.html": "c7b9aec8eff12c17dcea8fb894e2720f842ec620ec8b64a7300d04f9af0045ee",
  "schools/western-governors-university/index.html": "bfdae19d463fb71a317d28a21094890434e923d4c3387a50b8233440a1c8813a",
  "terms/index.html": "9cf7f6a3f2ba721abe02b0953d990a84893b1b6aa95a680d85ac80bed311f20d"
};
const privatePages=[
  "account.html",
  "admin.html",
  "audit.html",
  "compare-plans.html",
  "courses.html",
  "coverage.html",
  "degree-audit.html",
  "guided.html",
  "import-courses.html",
  "plan.html",
  "portal.html",
  "request-plan.html"
];
const costHooks={
  "index.html": [
    "data-cost-after",
    "data-cost-after-label",
    "data-cost-after-outside-bar",
    "data-cost-after-terms",
    "data-cost-after-university-bar",
    "data-cost-before",
    "data-cost-before-bar",
    "data-cost-before-label",
    "data-cost-before-terms",
    "data-cost-budget",
    "data-cost-card-after",
    "data-cost-card-before",
    "data-cost-card-savings",
    "data-cost-card-scenario",
    "data-cost-comparison",
    "data-cost-entry",
    "data-cost-error",
    "data-cost-facts",
    "data-cost-fees",
    "data-cost-fields",
    "data-cost-pace",
    "data-cost-pace-field",
    "data-cost-pace-label",
    "data-cost-pace-note",
    "data-cost-percent",
    "data-cost-policy",
    "data-cost-program",
    "data-cost-savings",
    "data-cost-savings-label",
    "data-cost-scenario",
    "data-cost-school",
    "data-cost-sources",
    "data-cost-speed",
    "data-cost-time-note",
    "data-cost-timing",
    "data-cost-transfer",
    "data-cost-transfer-label"
  ],
  "compare/index.html": [
    "data-cost-after",
    "data-cost-after-label",
    "data-cost-after-outside-bar",
    "data-cost-after-terms",
    "data-cost-after-university-bar",
    "data-cost-before",
    "data-cost-before-bar",
    "data-cost-before-label",
    "data-cost-before-terms",
    "data-cost-budget",
    "data-cost-comparison",
    "data-cost-error",
    "data-cost-facts",
    "data-cost-fees",
    "data-cost-fields",
    "data-cost-pace",
    "data-cost-pace-field",
    "data-cost-pace-label",
    "data-cost-pace-note",
    "data-cost-percent",
    "data-cost-policy",
    "data-cost-program",
    "data-cost-row-after",
    "data-cost-row-before",
    "data-cost-row-savings",
    "data-cost-row-timing",
    "data-cost-row-transfer",
    "data-cost-savings",
    "data-cost-savings-label",
    "data-cost-scenario",
    "data-cost-school",
    "data-cost-sources",
    "data-cost-speed",
    "data-cost-table-entry",
    "data-cost-time-note",
    "data-cost-timing",
    "data-cost-transfer",
    "data-cost-transfer-label"
  ]
};
const robotsProtectedPages=[
  "account.html",
  "admin.html",
  "audit.html",
  "coverage.html",
  "guided.html",
  "plan.html",
  "portal.html",
  "request-plan.html"
];
const costSchools=[
  "liberty-residential",
  "liberty-online",
  "snhu-online",
  "tesu-standard",
  "charter-oak",
  "umpi-yourpace",
  "wgu-project-management"
];
const familyPages={
 'discovery-design.css':['portal.html','programs.html','request-plan.html','guided.html','audit.html','degree-audit.html','school.html'],
 'collection-design.css':['courses.html','import-courses.html'],
 'comparison-design.css':['compare-plans.html'],
 'community-design.css':['community.html'],
 'settings-design.css':['account.html','admin.html','coverage.html']
};
const read=name=>fs.readFileSync(path.join(dist,name),'utf8');
const decode=value=>String(value).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&(amp|quot|apos|lt|gt|nbsp);/g,(_,name)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[name]);
const normalized=value=>decode(value).replace(/\s+/g,' ').trim();
const text=html=>normalized(html.replace(/<!--[^]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[^]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' '));
function tags(html){
 const clean=html.replace(/<!--[^]*?-->/g,'').replace(/(<script\b[^>]*>)[^]*?<\/script>/gi,'$1</script>').replace(/(<style\b[^>]*>)[^]*?<\/style>/gi,'$1</style>');
 return [...clean.matchAll(/<([a-z][\w:-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)].map(match=>{
  const attributes={};
  for(const attr of match[2].matchAll(/([^\s=<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g))attributes[attr[1].toLowerCase()]=decode(attr[2]??attr[3]??attr[4]??'');
  return {name:match[1].toLowerCase(),attributes};
 });
}
const walk=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(directory,entry.name)):[path.join(directory,entry.name)]);
const htmlFiles=walk(dist).filter(file=>file.endsWith('.html')).map(file=>path.relative(dist,file).replaceAll(path.sep,'/')).sort();
const documents=new Map(htmlFiles.map(file=>{const html=read(file);return[file,{html,tags:tags(html)}];}));
const documentURL=file=>new URL('/'+file.replace(/index\.html$/,''),origin);
const localPath=(file,reference)=>new URL(reference,documentURL(file)).pathname;
const styles=(file,doc)=>doc.tags.filter(tag=>tag.name==='link'&&tag.attributes.rel?.toLowerCase()==='stylesheet').map(tag=>localPath(file,tag.attributes.href));
const scripts=(file,doc)=>doc.tags.filter(tag=>tag.name==='script'&&tag.attributes.src).map(tag=>localPath(file,tag.attributes.src));
const bodyClasses=doc=>new Set((doc.tags.find(tag=>tag.name==='body')?.attributes.class||'').split(/\s+/));
const metadata=(doc,key,kind='name')=>doc.tags.find(tag=>tag.name==='meta'&&tag.attributes[kind]===key)?.attributes.content||'';
const canonical=doc=>doc.tags.find(tag=>tag.name==='link'&&tag.attributes.rel==='canonical')?.attributes.href||'';
const searchFingerprint=doc=>crypto.createHash('sha256').update(JSON.stringify({canonical:canonical(doc),title:normalized(doc.html.match(/<title\b[^>]*>([^]*?)<\/title>/i)?.[1]||''),description:normalized(metadata(doc,'description'))})).digest('hex');
function fileForURL(url){
 const pathname=decodeURIComponent(url.pathname);assert(!pathname.includes('\0'));
 const resolved=path.resolve(dist,'.'+pathname);assert(resolved===dist||resolved.startsWith(dist+path.sep),'Local asset cannot escape the static root');
 const candidates=pathname.endsWith('/')?[path.join(resolved,'index.html')]:[resolved,path.join(resolved,'index.html')];
 return candidates.find(file=>fs.existsSync(file)&&fs.statSync(file).isFile());
}

test('the redesign covers every retained page and assigns its shared and task-specific design',()=>{
 for(const file of retainedPages)assert(documents.has(file),file+' must not disappear during a redesign');
 assert(htmlFiles.length>=83,'The complete public and workspace website remains published');
 for(const [file,doc]of documents){
  // ds-core.css bundles ds-tokens, brand, experience and ds-components in that order (see the bundle test below).
  const css=styles(file,doc);assert.equal(css.filter(href=>href==='/ds-core.css').length,1,file+' has one brand and experience foundation');
  for(const retired of ['/ds-tokens.css','/brand.css','/experience.css','/ds-components.css'])assert(!css.includes(retired),file+' loads '+retired+' only through the ds-core.css bundle');
  if(bodyClasses(doc).has('public-page'))assert.equal(css.filter(href=>href==='/public-design.css').length,1,file+' uses the public reading and discovery design');
 }
 for(const [family,files]of Object.entries(familyPages))for(const file of files){const css=styles(file,documents.get(file));assert(css.includes('/workspace-design.css'),file+' retains shared workspace navigation styling');assert.equal(css.filter(href=>href==='/'+family).length,1,file+' gets the appropriate task layout');assert(css.indexOf('/'+family)>css.indexOf('/workspace-design.css'),file+' can adapt shared workspace styling to its task');}
 const planCSS=styles('plan.html',documents.get('plan.html'));assert.equal(planCSS.at(-1),'/ds-overlays.css','Shared overlays retain one final design owner');assert.equal(planCSS.filter(path=>path==='/plan-design.css').length,1,'The complete worksheet uses one canonical design');assert(!planCSS.includes('/plan-redesign.css'),'Retired worksheet refinements do not compete with the approved design');
 for(const [file,doc]of documents){const css=styles(file,doc);assert.equal(css.filter(path=>path==='/ds-overlays.css').length,1,file+' shares the same popup and drawer components');}
});

test('the shared foundation bundle is current and keeps brand tokens before the shared experience',()=>{
 const sources=['ds-tokens.css','brand.css','experience.css','ds-components.css'],bundle=read('ds-core.css');
 let previous=-1;for(const name of sources){const body=read(name).replace(/\s+$/,'');const index=bundle.indexOf(body);assert(index>previous,'ds-core.css contains the current '+name+' after the files before it');previous=index;}
});

test('every static stylesheet, script, image and downloadable template resolves locally',()=>{
 for(const [file,doc]of documents)for(const tag of doc.tags){
  const raw=tag.name==='script'||tag.name==='img'||tag.name==='source'?tag.attributes.src:tag.name==='link'&&tag.attributes.rel==='stylesheet'?tag.attributes.href:tag.name==='a'&&Object.hasOwn(tag.attributes,'download')?tag.attributes.href:null;
  if(raw&&!/^(?:data:|blob:)/i.test(raw)){const url=new URL(raw,documentURL(file));if(url.origin===origin)assert(fileForURL(url),file+' references a missing static asset: '+raw);}
  if(['img','source'].includes(tag.name)&&tag.attributes.srcset)for(const candidate of tag.attributes.srcset.split(',')){const reference=candidate.trim().split(/\s+/)[0];if(!reference||reference.startsWith('data:'))continue;const url=new URL(reference,documentURL(file));if(url.origin===origin)assert(fileForURL(url),file+' references a missing responsive image: '+reference);}
 }
});

test('page IDs remain unique and workspace controls, form fields and script order stay wired',()=>{
 for(const [file,doc]of documents){const ids=doc.tags.map(tag=>tag.attributes.id).filter(Boolean);assert.equal(new Set(ids).size,ids.length,file+' must not duplicate a live control ID');}
 for(const [file,contract]of Object.entries(workspaceContracts)){
  const doc=documents.get(file),ids=new Set(doc.tags.map(tag=>tag.attributes.id).filter(Boolean));
  for(const id of contract.ids)assert(ids.has(id),file+' lost existing control '+id);
  const fields=doc.tags.filter(tag=>['input','select','textarea','button'].includes(tag.name)&&tag.attributes.name).map(tag=>tag.attributes.name);
  for(const name of new Set(contract.fields))assert(fields.includes(name),file+' lost original form field '+name);
  const loaded=scripts(file,doc);let previous=-1;
  for(const required of contract.scripts){const index=loaded.indexOf('/'+required);assert(index>previous,file+' must retain dependency order for '+required);previous=index;}
 }
});

test('imports retain batch file support and templates while secret entry remains masked',()=>{
 const doc=documents.get('import-courses.html'),upload=doc.tags.find(tag=>tag.attributes.id==='import-files');assert(upload&&upload.name==='input');assert.equal(upload.attributes.type,'file');assert(Object.hasOwn(upload.attributes,'multiple'),'Students can still import several records at once');
 for(const extension of ['.pdf','.xlsx','.csv','.tsv','.txt'])assert(upload.attributes.accept.split(',').includes(extension),'Original upload type remains supported: '+extension);
 const templates=doc.tags.filter(tag=>tag.name==='a'&&Object.hasOwn(tag.attributes,'download')).map(tag=>localPath('import-courses.html',tag.attributes.href));
 for(const filename of ['/data/credit-import-template.csv','/data/credit-import-template.xlsx'])assert(templates.includes(filename),'Downloadable course template remains accessible without JavaScript');
 const key=documents.get('admin.html').tags.find(tag=>tag.attributes.id==='ai-api-key');assert.equal(key.attributes.type,'password');assert.equal(key.attributes.autocomplete,'off');assert(!key.attributes.value,'The visual redesign cannot seed an API key into HTML');
 const courseFields=documents.get('courses.html').tags.filter(tag=>['input','select'].includes(tag.name));
 for(const name of ['credits','creditSystem','completedOn'])assert(!Object.hasOwn(courseFields.find(tag=>tag.attributes.name===name).attributes,'required'),name+' may remain unknown in a provisional original record');
});

test('the public cost calculator retains its controls, output hooks and complete school choices',()=>{
 for(const file of ['compare/index.html']){
  const doc=documents.get(file);
  for(const hook of costHooks[file])assert(doc.tags.some(tag=>Object.hasOwn(tag.attributes,hook)),file+' lost calculator hook '+hook);
  const schoolSelect=doc.html.match(/<select\b[^>]*data-cost-school[^>]*>([^]*?)<\/select>/i)?.[1];assert(schoolSelect,file+' has a school selector');
  const values=tags(schoolSelect).filter(tag=>tag.name==='option').map(tag=>tag.attributes.value);
  for(const value of costSchools)assert(values.includes(value),file+' lost existing college scenario '+value);
  for(const source of ['cost-engine.js','cost-comparison.js'])assert(scripts(file,doc).includes('/'+source),file+' retains the real calculator rather than a decorative replacement');
 }
 assert(!documents.get('index.html').html.includes('data-cost-comparison'),'the homepage stays short and leaves the generic calculator on Compare');
});

test('every guide and article keeps its complete source content, navigable sections and citations',()=>{
 const content=JSON.parse(fs.readFileSync(path.join(root,'content/public-content.json'),'utf8'));
 for(const article of content.articles){
  const file=(article.type==='guide'?'guides/':'blog/')+article.slug+'/index.html',doc=documents.get(file);assert(doc,file+' remains published');const visible=text(doc.html),ids=new Set(doc.tags.map(tag=>tag.attributes.id).filter(Boolean));
  assert(visible.includes(normalized(article.title)),file+' retains its real article title');
  article.sections.forEach((section,index)=>{
   assert(ids.has('section-'+(index+1)),file+' keeps section anchors');assert(doc.tags.some(tag=>tag.name==='a'&&tag.attributes.href==='#section-'+(index+1)),file+' keeps its table-of-contents link');
   for(const paragraph of section.paragraphs||[])assert(visible.includes(normalized(paragraph)),file+' lost substantive guidance: '+paragraph.slice(0,90));
   for(const bullet of section.bullets||[])assert(visible.includes(normalized(bullet)),file+' lost substantive guidance: '+bullet.slice(0,90));
  });
  for(const source of article.sources||[])assert(doc.tags.some(tag=>tag.name==='a'&&tag.attributes.href===source.url),file+' retains citation '+source.url);
  for(const related of article.related||[]){const next=content.articles.find(item=>item.slug===related);assert(next);const href='/'+(next.type==='guide'?'guides/':'blog/')+next.slug+'/';assert(doc.tags.some(tag=>tag.name==='a'&&tag.attributes.href===href),file+' retains related guide '+related);}
 }
});

test('existing public search identities and private search boundaries survive the redesign',()=>{
 const sitemap=read('sitemap.xml'),sitemapURLs=[...sitemap.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(match=>decode(match[1]).trim()),robots=read('robots.txt');
 for(const [file,fingerprint]of Object.entries(searchContracts)){const doc=documents.get(file);assert.equal(searchFingerprint(doc),fingerprint,file+' changed its canonical, page title or search description');const robots=metadata(doc,'robots')||'';if(/noindex/i.test(robots))assert(!sitemapURLs.some(value=>new URL(value).pathname==='/'+file),file+' is noindex and stays out of the sitemap');else assert(sitemapURLs.includes(canonical(doc)),file+' keeps its discoverable public route');}
 for(const file of privatePages){const doc=documents.get(file);assert(/noindex/i.test(metadata(doc,'robots')),file+' stays out of search');assert(!sitemapURLs.some(value=>new URL(value).pathname==='/'+file),file+' cannot enter the public sitemap');if(robotsProtectedPages.includes(file))assert(robots.includes('Disallow: /'+file),file+' keeps its existing robots boundary');}
 for(const [file,doc]of documents)for(const script of doc.html.matchAll(/<script\b([^>]*)>([^]*?)<\/script>/gi)){
  if(!/\btype=["']application\/ld\+json["']/i.test(script[1]))continue;
  const visit=value=>{if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object'){assert(!Object.hasOwn(value,'aggregateRating'),file+' cannot gain invented public review scores');Object.values(value).forEach(visit);}};
  visit(JSON.parse(script[2]));
 }
});
