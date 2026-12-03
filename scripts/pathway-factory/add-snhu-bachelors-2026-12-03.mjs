/**
 * Adds five Southern New Hampshire University (SNHU) online bachelor's programs (research round 2, 2026-12-03):
 * BS Business Administration, BA Psychology, BS Information Technologies, BS Healthcare Administration, BS Criminal Justice.
 * Ledger: SNHU University Catalog - Fall 2026 (public Kuali catalog API behind snhu.edu/admission/academic-catalogs):
 * the five program records, General Education: The Commons and Business Core, plus the Transfer Credit, Credit for
 * Prior Learning, Institutional Credit Requirements, First Year Cornerstone, General Education Anti-Encroachment,
 * General Education Transfer and Degree and Certificate Requirements policies. Pricing and term length come from
 * snhu.edu (online tuition page and the program pages); accreditation (NECHE) from snhu.edu/about-us/accreditations.
 * Outside options: ONLY SNHU's own Credit for Prior Learning (Experiences) catalog entries for Sophia, Study.com,
 * StraighterLine, UPI Study and CLEP, each captured from SNHU's catalog API. An entry that awards an SNHU course the
 * program names (or lists as a choice) is a school-published match; an entry that awards an elective or a course
 * that only fits an elective or category rule is placed conservatively and marked as needing SNHU's confirmation.
 * The older Sophia partner-page rows in equivalencies.json are kept unchanged; these programs list their options
 * explicitly (optionRows), so those rows never apply here.
 * Conservative choices:
 *  - Only 3-credit awards from 3-credit provider courses are used; split awards (e.g. CLEP College Composition's
 *    ENG130 plus elective) are not modeled.
 *  - Each outside course is used for one requirement only (SNHU awards no duplicate transfer credit).
 *  - The plan stays at the confirmation tier: SNHU decides every award when it evaluates official transcripts.
 * Idempotent: re-running rewrites the same files.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ID='snhu',kitDir=path.join(root,'content/pathway-kits',ID);
fs.mkdirSync(path.join(kitDir,'programs'),{recursive:true});
const readOr=(f,d)=>fs.existsSync(path.join(kitDir,f))?JSON.parse(fs.readFileSync(path.join(kitDir,f),'utf8')):d;
const write=(f,v)=>fs.writeFileSync(path.join(kitDir,f),JSON.stringify(v,null,2)+'\n');
const CHECKED='2026-12-03',RECHECK='2027-03-03',REVIEW='snhu-cpl-catalog-review-2026-12-03';
const CATALOG_ID='69e917a2592741290eff3c61',EXP_CATALOG='62d0386e064ce7001cec61d1';
const KUALI='https://snhu.kuali.co/api/v1/catalog';
const EDITION='SNHU University Catalog - Fall 2026 (effective June 30, 2026 to January 3, 2027), public Kuali catalog record, accessed 2026-12-03';
const EXP_EDITION='SNHU Credit for Prior Learning (Experiences) catalog record, accessed 2026-12-03';
const norm=t=>String(t||'').normalize('NFKC').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\s+/g,' ').trim().toLowerCase();

// [SNHU experience pid, provider, provider course code, SNHU experience title, awarded SNHU course, its title, minimum CLEP score, capture]
const EXPERIENCES=[
 ["SyJt_PeqU", "CLEP", "CLEP-0007", "American Government", "POL210", "American Politics", 50, "a682a6d1ecb46bf3"],
 ["HJdOqDeqL", "CLEP", "CLEP-0013", "College Algebra", "MAT136", "Introduction to Quantitative Analysis", 50, "ca0085824e07dfe0"],
 ["HkoIR_l58", "CLEP", "CLEP-0020", "Introductory Psychology", "PSY108", "Introduction to Psychology", 50, "5614160fab897442"],
 ["S1Uw3_g5U", "CLEP", "CLEP-0021", "Human Growth & Development", "PSY211", "Lifespan Development", 50, "f7a8b5e062bcedf4"],
 ["SkdbCOx5I", "CLEP", "CLEP-0025", "Introductory Business Law", "BUS206", "Business Law I", 50, "a89e65127f0a5d0e"],
 ["SJO3ZFeqI", "CLEP", "CLEP-0027", "Principles of Macroeconomics", "ECO202", "Macroeconomics", 50, "5f49ee3c8f355cb2"],
 ["HkJefFgqI", "CLEP", "CLEP-0028", "Principles of Management", "OL215", "Principles of Management", 50, "388e22a2deb93da1"],
 ["HJXEGYe5L", "CLEP", "CLEP-0029", "Principles of Marketing", "MKT205", "Applied Marketing Strategies", 50, "9f5e28eda41ad1c9"],
 ["r1-_zFl9L", "CLEP", "CLEP-0030", "Principles of Microeconomics", "ECO201", "Microeconomics", 50, "4486f3c114ef3201"],
 ["rkWVkdxcL", "CLEP", "CLEP-0039", "Financial Accounting", "ACC201", "Financial Accounting", 50, "3825a7b86c2c1692"],
 ["BJY0Tvl5U", "CLEP", "CLEP-0041", "College Composition Modular", "ENG130", "Foundations of Written Communication", 50, "8632250bb71af4e5"],
 ["rkcF4ClRU", "Sophia", "English Composition I", "English Composition I", "ENG130", "Foundations of Written Communication", null, "5651fd5178639374"],
 ["H1hP7SHqD", "Sophia", "English Composition II", "English Composition II", "ENG190", "Research and Persuasion", null, "622d25f4c7c76272"],
 ["HJkUV0gRI", "Sophia", "MATH1001", "College Algebra", "MAT136", "Introduction to Quantitative Analysis", null, "a318f83fbf4328c3"],
 ["HJbtBCgAL", "Sophia", "SOPH-0005", "Introduction to Statistics", "MAT240", "Applied Statistics", null, "3955a84eb7792919"],
 ["B1h74CgRL", "Sophia", "SOPH-0006", "Art History I", "FAS201", "Introduction to Humanities I", null, "4db17cb4b77437f9"],
 ["BJdf4ClAI", "Sophia", "SOPH-0008", "Approaches to Studying Religions", "PHL230", "Religions of the World", null, "e5a93840f8173b28"],
 ["ryHQUAlAL", "Sophia", "SOPH-0009", "Visual Communications", "GRA205", "Fundamentals of Design", null, "6e432b820f88d0e0"],
 ["H1g9-6M8j", "Sophia", "SOPH-0010", "Financial Accounting", "ACC201", "Financial Accounting", null, "d7666a181a73c03f"],
 ["ry2iHAgAU", "Sophia", "SOPH-0011", "Microeconomics", "ECO201", "Microeconomics", null, "d781d032527f5239"],
 ["rJ9qr0eR8", "Sophia", "SOPH-0012", "Macroeconomics", "ECO202", "Macroeconomics", null, "6dc4e606a530b2d0"],
 ["SJJTrRgRU", "Sophia", "SOPH-0013", "Project Management", "QSO340", "Project Management", null, "8d4a382cf93ef785"],
 ["BymXBAgCL", "Sophia", "SOPH-0014", "Introduction to Business", "OL110", "Introduction to Business", null, "b3251cd12816ed21"],
 ["HJSsVReR8", "Sophia", "SOPH-0016", "Environmental Science", "ENV101", "Environmental Science", null, "26caa0fa909fcfb3"],
 ["BkUESCxA8", "Sophia", "SOPH-0020", "Introduction to Ethics", "PHL212", "Introduction to Ethics", null, "49aeb306adce5c06"],
 ["r1sgI0xCI", "Sophia", "SOPH-0022", "U.S. History I", "HIS113", "United States History I: 1607-1865", null, "22173d669e2f88b3"],
 ["HJDSB0e0L", "Sophia", "SOPH-0023", "Introduction to Information Technology", "IT200", "Fundamentals of Information Technology", null, "ef19bb173fb64c40"],
 ["Hy7ArAx0U", "Sophia", "SOPH-0024", "Public Speaking", "COM213", "Public Speaking and Presentation Skills", null, "f4a2f328da916338"],
 ["HklMI0gAL", "Sophia", "SOPH-0025", "U.S. History II", "HIS114", "United States History II: 1865-Present", null, "a267e09c0fb9c542"],
 ["SykHE0l0L", "Sophia", "SOPH-0029", "Art History II", "FAS202", "Introduction to Humanities II", null, "dc0bad39827c8685"],
 ["B1E2fHH9w", "Sophia", "SOPH-0032", "Business Law", "BUS206", "Business Law I", null, "3f2043b55e9f4fc2"],
 ["B12n7rH5D", "Sophia", "SOPH-0033", "Principles of Finance", "FIN320", "Principles of Finance", null, "6371a3af474d3260"],
 ["BkYiVAEiO", "Sophia", "SOPH-0034", "Workplace Communication", "ENG220", "Business Communication", null, "1249af59ab5fbbb7"],
 ["ByU1Ivgvd", "Sophia", "SOPH-0043", "Introduction to Web Development", "IT270", "Web Site Design", null, "ebb33c8160211835"],
 ["HkOOzvSNs", "Sophia", "SOPH-0044", "Personal Finance", "FIN250", "Personal Financial Planning", null, "f69428022d7b4f12"],
 ["rJMWJI-tO", "Sophia", "SOPH-0047", "Introduction to Relational Databases", "CS231", "Database Systems", null, "c0426fe741978ac7"],
 ["rJeOmDFkK", "Sophia", "SOPH-0048", "Introduction to Psychology PSYC1010", "PSY108", "Introduction to Psychology", null, "f3caa1a5ef925654"],
 ["HJ1StmJCO", "Sophia", "SOPH-0049", "Workplace Writing II", "ENG190", "Research and Persuasion", null, "f7eb7bea72cc1367"],
 ["B1w_SK-RK", "Sophia", "SOPH-0051", "Introduction to Sociology SOCl1010", "SOC112", "Introduction to Sociology", null, "df86fac145fa772e"],
 ["rkCXlJ13q", "Sophia", "SOPH-0054", "Principles of Management", "OL215", "Principles of Management", null, "96ad000cc137fc84"],
 ["ryco13_f5", "Sophia", "SOPH-0055", "Introduction to College Mathematics", "MAT136", "Introduction to Quantitative Analysis", null, "729df9c4b3250dc9"],
 ["By1HsYZ0q", "Sophia", "SOPH-0059", "Business Communication", "ENG220", "Business Communication", null, "c4e75e92426307a7"],
 ["rkUxM3p7o", "Sophia", "SOPH-0062", "Introduction to Java Programming", "IT145", "Foundation in Application Development", null, "608be31e46f5eec0"],
 ["Skc3LDRDj", "Sophia", "SOPH-0065", "Critical Thinking", "PHL111", "Introduction to Critical Thinking", null, "6e1b052abc31d41d"],
 ["rJLSWD7cj", "Sophia", "SOPH-0069", "Precalculus", "MAT142", "Precalculus with Limits", null, "d2c0b6cf5ad06695"],
 ["B1rZkKSsn", "Sophia", "SOPH-0071", "U.S. Government", "POL210", "American Politics", null, "8e8055e91c2139eb"],
 ["SkEnZkwq3", "Sophia", "SOPH-0073", "Anatomy & Physiology I", "BIO205", "Human Anatomy and Physiology I", null, "d13dbcab20b94005"],
 ["ByUWONmdp", "Sophia", "SOPH-0078", "Lifespan Development", "PSY211", "Lifespan Development", null, "491f7fb5cef9a677"],
 ["rJqa7XQuT", "Sophia", "SOPH-0079", "Managerial Accounting", "ACC202", "Managerial Accounting", null, "4470d207a88c8259"],
 ["Sy2jgsSPC", "Sophia", "SOPH-0084", "Criminology", "CJ340", "Criminology", null, "3648b08d1d05a67a"],
 ["r1HZXP5O1l", "Sophia", "SOPH-0086", "Operations Management", "QSO300", "Operations Management", null, "8e4590335ed73a63"],
 ["SyrRhcc0Jx", "Sophia", "SOPH-0089", "Human Resource Management", "HRM200", "Human Resource Functions", null, "7edb1dca6eb2d331"],
 ["HJJpck3Ayx", "Sophia", "SOPH-0090", "Introduction to Criminal Justice", "CJ112", "Introduction to Criminal Justice", null, "9cedbaa78dee1355"],
 ["SyXgbDWSlx", "Sophia", "SOPH-0091", "Business Data Analytics", "QSO250", "Business Analytics", null, "8073d05ca13ac76a"],
 ["S1nKOAlCL", "StraighterLine", "OOSL-0001", "Introduction to Business", "OL110", "Introduction to Business", null, "859ab6bb5a02ad1c"],
 ["rkmdvCxRI", "StraighterLine", "OOSL-0002", "College Algebra", "MAT136", "Introduction to Quantitative Analysis", null, "4b85c2c3eff44682"],
 ["rku9wAeRL", "StraighterLine", "OOSL-0005", "English Composition I", "ENG130", "Foundations of Written Communication", null, "88ce1074a35493db"],
 ["Skojv0gRL", "StraighterLine", "OOSL-0006", "English Composition II", "ENG190", "Research and Persuasion", null, "4ad8bc99ba98b67b"],
 ["H1-cq0lRL", "StraighterLine", "OOSL-0007", "Macroeconomics", "ECO202", "Macroeconomics", null, "ed58afd0c00c0730"],
 ["rJW-jAxRI", "StraighterLine", "OOSL-0008", "Microeconomics", "ECO201", "Microeconomics", null, "46f667ad56e086cf"],
 ["ByMvDRx08", "StraighterLine", "OOSL-0011", "Business Statistics", "MAT240", "Applied Statistics", null, "7ed6db95f8fddf94"],
 ["rytz5Ag0U", "StraighterLine", "OOSL-0027", "Introduction to Psychology", "PSY108", "Introduction to Psychology", null, "cf23a579142fd60b"],
 ["HkwxPAxCI", "StraighterLine", "OOSL-0028", "Anatomy & Physiology I", "BIO205", "Human Anatomy and Physiology I", null, "63710f904277f473"],
 ["SyhDqCgAL", "StraighterLine", "OOSL-0035", "Introduction to Sociology", "SOC112", "Introduction to Sociology", null, "0a9fdb881c53b9ea"],
 ["BJrQs0eRI", "StraighterLine", "OOSL-0036", "Personal Finance", "FIN250", "Personal Financial Planning", null, "5ea20109fb7b5eb4"],
 ["HJOJh0g0U", "StraighterLine", "OOSL-0039", "United States History I", "HIS113", "United States History I: 1607-1865", null, "f2c7069b1bf6df0a"],
 ["rJ4Mi0l0U", "StraighterLine", "OOSL-0042", "Organizational Behavior", "OL342", "Organizational Behavior", null, "e732d9d19cbd5c81"],
 ["SJAx2AxC8", "StraighterLine", "OOSL-0044", "United States History II", "HIS114", "United States History II: 1865-Present", null, "9cb945dfd947c647"],
 ["ryDyORe0I", "StraighterLine", "OOSL-0045", "Financial Accounting", "ACC201", "Financial Accounting", null, "570bf9529cf8c2e0"],
 ["Bk1IPClRU", "StraighterLine", "OOSL-0048", "Business Law", "BUS206", "Business Law I", null, "37d539d564791d9a"],
 ["SkLhd0lCI", "StraighterLine", "OOSL-0052", "Introduction to Communications", "COM213", "Public Speaking and Presentation Skills", null, "6b00ad0ca19d879d"],
 ["rJqgYCeA8", "StraighterLine", "OOSL-0055", "Introduction to Environmental Science", "ENV101", "Environmental Science", null, "8c3c3e37e4bf0744"],
 ["Sk6jF0xRL", "StraighterLine", "OOSL-0060", "Introduction to Philosophy", "PHL210", "Introduction to Philosophy", null, "55404606dbab48a5"],
 ["Bk20LCeAU", "StraighterLine", "OOSL-0063", "American Government", "POL210", "American Politics", null, "ed95789d352d9450"],
 ["rJyt9AlRI", "StraighterLine", "OOSL-0070", "Introduction to Statistics", "MAT240", "Applied Statistics", null, "511636fad8e1322b"],
 ["ry2-h9qGze", "StraighterLine", "OOSL-0108", "Quantitative Reasoning", "MAT126", "Mathematical Reasoning for Modern Problem-Solving", null, "0c83adc934008d8a"],
 ["HyFssDeMMx", "StraighterLine", "OOSL-0123", "Introduction to Ethics", "PHL212", "Introduction to Ethics", null, "f78761e3f3617d3c"],
 ["H1iyIpdkzx", "StraighterLine", "OOSL-0125", "Human Resource Management", "OL211", "Human Resource Management", null, "bdb5106af7ef77e3"],
 ["Symfd-WCU", "Study.com", "SDCM-0001", "Biology 101: Intro to Biology", "BIO120", "General Biology I", null, "a9cd5cbbbfed7471"],
 ["SyszqZZ0I", "Study.com", "SDCM-0006", "Business 101: Principles of Management", "OL215", "Principles of Management", null, "3d29f29dff9d2ab9"],
 ["H1iXq-b0L", "Study.com", "SDCM-0007", "Business 102: Principles of Marketing", "MKT205", "Applied Marketing Strategies", null, "453bd14f0196bf59"],
 ["Syj2FbW0I", "Study.com", "SDCM-0009", "Business 107: Organizational Behavior", "OL342", "Organizational Behavior", null, "0f9de4d7f257d875"],
 ["H1GnTRxRI", "Study.com", "SDCM-0013", "Math 101: College Algebra", "MAT136", "Introduction to Quantitative Analysis", null, "dd5e53b05e623fac"],
 ["HkdRCLeDd", "Study.com", "SDCM-0015", "Math 103: Precalculus", "MAT142", "Precalculus with Limits", null, "b45125b3a1ae5e06"],
 ["BJsEtZWAI", "Study.com", "SDCM-0017", "Psychology 101: Intro to Psychology", "PSY108", "Introduction to Psychology", null, "17a63b0af83a8162"],
 ["S1_S_ZWRU", "Study.com", "SDCM-0024", "Business 100: Intro to Business", "OL110", "Introduction to Business", null, "4656ada643adf400"],
 ["HJ1LF--AU", "Study.com", "SDCM-0025", "Business 103: Introductory Business Law", "BUS206", "Business Law I", null, "2f212e9ab0d554e0"],
 ["HkBcvZZAI", "Study.com", "SDCM-0026", "Business 106: Human Resource Management", "OL211", "Human Resource Management", null, "3c23b32cc5e8408f"],
 ["ry2dkU0qu", "Study.com", "SDCM-0028", "Chemistry 101: General Chemistry", "CHM101", "Fundamentals of Chemistry", null, "e39596d1c2a5c7da"],
 ["SyZ7ujJlex", "Study.com", "SDCM-0033", "Math 105: Precalculus Algebra", "MAT140", "Precalculus", null, "1ebed36965e566e8"],
 ["H1Ac30g0I", "Study.com", "SDCM-0042", "Political Science 102: American Government", "POL210", "American Politics", null, "31e36038382f468e"],
 ["Bked2ClAL", "Study.com", "SDCM-0050", "Business 312: Advanced Operations Management", "QSO321", "People, Planet, and Profit", null, "99371e4c3927f3a5"],
 ["rJWZTnpTd", "Study.com", "SDCM-0052", "Business 113: Business Communication", "ENG220", "Business Communication", null, "d9c1112e6b3deb8b"],
 ["BkSTMnlQxg", "Study.com", "SDCM-0053", "Business 307: Leadership & Organizational Behavior", "OL342", "Organizational Behavior", null, "bd6465901c2d6590"],
 ["HJmp6RgR8", "Study.com", "SDCM-0057", "English 104: College Composition I", "ENG130", "Foundations of Written Communication", null, "7701a2cd60156630"],
 ["HyEBtwlvu", "Study.com", "SDCM-0058", "English 305: Advanced Technical Writing", "COM343", "Technical Writing Communication", null, "d837bd2651512f3c"],
 ["r1515W-AU", "Study.com", "SDCM-0059", "Finance 102: Personal Finance", "FIN250", "Personal Financial Planning", null, "50cfa0682f37e3b2"],
 ["SyRSoXMPbe", "Study.com", "SDCM-0064", "Math 107: Quantitative Literacy", "MAT126", "Mathematical Reasoning for Modern Problem-Solving", null, "f2fd72d22eeb5fb8"],
 ["rkb-6XabK", "Study.com", "SDCM-0068", "Statistics 101: Principles of Statistics", "MAT240", "Applied Statistics", null, "1fa0c588ddce4266"],
 ["Skv7KbbAI", "Study.com", "SDCM-0076", "Accounting 102: Intro to Managerial Accounting", "ACC202", "Managerial Accounting", null, "89cd38f2cb8e483a"],
 ["rykZLRIcT", "Study.com", "SDCM-0085", "Business 314: Employment Law", "HRM310", "Employee and Labor Relations", null, "f95cbb7f5b051733"],
 ["Sy1OXCc2j", "Study.com", "SDCM-0086", "Business 315: Logistics & Supply Chain Management", "QSO330", "Supply Chain Management", null, "747ce495cbf29461"],
 ["S1Q0pAxAU", "Study.com", "SDCM-0089", "English 105: College Composition II", "ENG190", "Research and Persuasion", null, "e67402fc80f3ef10"],
 ["Byh1dbb0I", "Study.com", "SDCM-0115", "Business 120: International Business", "INT220", "Global Dimensions in Business", null, "5cbd6fbb1242574e"],
 ["r1m1_gCoR", "Study.com", "SDCM-0142", "Business 318: Management Ethics", "PHL316", "Business Ethics", null, "84328725e65a1612"],
 ["r1-IOzn5C", "Study.com", "SDCM-0151", "Marketing 308: Applied Marketing", "MKT205", "Applied Marketing Strategies", null, "9cb038073a02b0c2"],
 ["S1skWW6xs", "Study.com", "SDCM-0161", "Philosophy 103: Ethics - Theory & Practice", "PHL212", "Introduction to Ethics", null, "ace68107fa185613"],
 ["HyKD8_Yobe", "Study.com", "SDCM-0169", "Health 310: Human Resource Management in Healthcare", "HRM200", "Human Resource Functions", null, "46db464684bedaeb"],
 ["ryB1Qm205", "Study.com", "SDCM-0182", "Psychology 316: Advanced Social Psychology", "PSY355", "Theories of Social Psychology", null, "4cd73c761ff865ed"],
 ["B1AxrenlY", "Study.com", "SDCM-0187", "Communications 301: Diversity and Intercultural Communication", "COM220", "Intercultural Communication", null, "9161e7c7434d26d9"],
 ["SJDcJx5n_", "Study.com", "SDCM-0196", "Computer Science 105: Introduction to Operating Systems", "IT202", "Computer Operating Systems", null, "51bbfdce8541e65d"],
 ["rJmizPt1t", "Study.com", "SDCM-0199", "Computer Science 115: Programming in Java", "IT145", "Foundation in Application Development", null, "f0bb716d0bf8ef37"],
 ["By-vg4Nhq", "Study.com", "SDCM-0201", "Computer Science 305: Operating Systems", "CS230", "Operating Platforms", null, "595254a98416c97b"],
 ["SyKWhk89o", "Study.com", "SDCM-0212", "Computer Science 107: Database Fundamentals", "DAD220", "Introduction to Structured Database Environments", null, "456f77c92749c012"],
 ["HJ7d8186O", "Study.com", "SDCM-0213", "Computer Science 108: Introduction to Networking", "IT212", "Introduction to Computer Networks", null, "a4e8aef998807dc7"],
 ["rkjSjIxwd", "Study.com", "SDCM-0216", "Computer Science 113: Programming in Python", "IT140", "Introduction to Scripting", null, "9ec6748f2f34d536"],
 ["rknY7cRwo", "Study.com", "SDCM-0218", "Computer Science 204: Database Programming", "IT235", "Database Design", null, "f93cf33cde7395d6"],
 ["S1t0ztLlj", "Study.com", "SDCM-0220", "Computer Science 307: Software Engineering", "CS250", "Software Development Lifecycle", null, "3e6dea19cb65e68c"],
 ["H1PQ6CgAU", "Study.com", "SDCM-0225", "Business 212: Business Statistics", "MAT240", "Applied Statistics", null, "c8b69c9ea72448af"],
 ["BkIEO3Fobe", "Study.com", "SDCM-0249", "Computer Science 104: Intro to Web Development", "IT270", "Web Site Design", null, "460569cc37037774"],
 ["Hk8y0WHVze", "Study.com", "SDCM-0259", "Physics 112L: Physics II with Lab", "PHY216", "Physics II", null, "9691ed87b13aec01"],
 ["H19xj2ZHgg", "UPI Study", "UPIS-0005", "Introduction to Sociology", "SOC112", "Introduction to Sociology", null, "6b3ac61decb56f9b"],
 ["HJgt3IgHxl", "UPI Study", "UPIS-0006", "Introduction to Psychology", "PSY108", "Introduction to Psychology", null, "b897cfd74c6851c0"],
 ["HJ1eTPjzeg", "UPI Study", "UPIS-0007", "Physics I", "PHY215", "Physics I", null, "00657e00c654d8bd"],
 ["S1HEhw8Bbx", "UPI Study", "UPIS-0012", "Computer Science 200: Fundamentals of Information Technology", "IT100", "Introduction to Information Technology", null, "5a6401e11e424909"],
 ["Hy992lTPZl", "UPI Study", "UPIS-0015", "Principles of Marketing", "MKT113", "Introduction to Marketing", null, "f8a26e00062719bd"],
 ["H1EeoHlHlg", "UPI Study", "UPIS-0016", "Principles of Finance", "FIN320", "Principles of Finance", null, "49b50405b6dd3be7"],
 ["rku7OVlSle", "UPI Study", "UPIS-0017", "Macroeconomics", "ECO202", "Macroeconomics", null, "8e33ff8633c9a152"],
 ["rk7tLBgreg", "UPI Study", "UPIS-0018", "Microeconomics", "ECO201", "Microeconomics", null, "c537b8b631e4bb0d"],
 ["H1lYNgavbg", "UPI Study", "UPIS-0020", "Managerial Accounting", "ACC202", "Managerial Accounting", null, "b0f07ba3017e1c95"],
 ["SJcMCNTXze", "UPI Study", "UPIS-0024", "Cybersecurity", "CYB200", "Cybersecurity Foundations", null, "6a771e18182362e2"],
 ["rkYjoiwSGl", "UPI Study", "UPIS-0026", "Business 250: Business Law", "BUS206", "Business Law I", null, "1c3636884b944ab0"]];
// General Education: The Commons, category labels and listed 3-credit courses (catalog record order).
const GENED={
"CSOJ": {
"label": "Cornerstone Social Justice (CSOJ)",
"courses": [
[
"IDS104",
"Mindset and Growth for Lifelong Learning"
],
[
"IDS105",
"Cultural Awareness and Online Learning"
],
[
"FYS101",
"First Year Seminar"
]
]
},
"CHUM": {
"label": "Cornerstone Humanities (CHUM)",
"courses": [
[
"HUM102",
"Self, Society, and the Humanities"
],
[
"HUM110A",
"Foundations in Humanities (Learning to Look)"
],
[
"HUM110B",
"Foundations in Humanities (Exploring the Past)"
],
[
"HUM110C",
"Foundations in Humanities (The Literary Imagination)"
],
[
"HUM110D",
"Foundations in Humanities (Music and Meaning)"
],
[
"HUM110E",
"Foundations in Humanities (Philosophical Reasoning)"
]
]
},
"CENG": {
"label": "Cornerstone English (CENG)",
"courses": [
[
"ENG120",
"College Composition I"
],
[
"ENG130",
"Foundations of Written Communication"
],
[
"ENG190",
"Research and Persuasion"
],
[
"ENG200",
"Research and Composition"
]
]
},
"CMAT": {
"label": "Cornerstone Math (CMAT)",
"courses": [
[
"MAT126",
"Mathematical Reasoning for Modern Problem-Solving"
],
[
"MAT107",
"Mathematical Knowledge for Teaching I"
],
[
"MAT108",
"Mathematical Knowledge for Teaching II"
],
[
"MAT115",
"Math and Society"
],
[
"MAT135",
"The Heart of Mathematics"
],
[
"MAT142",
"Precalculus with Limits"
],
[
"MAT160",
"Introduction to Game Theory"
],
[
"MAT215",
"Introduction to Mathematical Modeling"
],
[
"MAT222",
"Introduction to Combinatorics"
],
[
"MAT225",
"Calculus I: Single-Variable Calculus"
],
[
"MAT239",
"Mathematics for Computing"
],
[
"MAT240",
"Applied Statistics"
],
[
"MAT241",
"Modern Statistics with Software"
],
[
"MAT260",
"Cryptology"
],
[
"MAT275",
"Calculus II: Integration and Series"
]
]
},
"CSST": {
"label": "Cornerstone Sustainability (CSST)",
"courses": [
[
"IDS150",
"Global Perspectives in Sustainability"
],
[
"BUS208",
"Sustainable Businesses"
],
[
"EG110",
"Engineering Ideas into Prototypes"
],
[
"ENV219",
"Environmental Issues"
],
[
"HIS270",
"American Environmental History"
],
[
"POL322",
"Stratagem: The Sustainable Development Simulation Game"
],
[
"SCI219",
"Environmental Issues"
],
[
"SCI220",
"Energy and Society"
],
[
"SPT215",
"Sports and Sustainability"
],
[
"SST101",
"Introduction to Sustainability"
]
]
},
"EETH": {
"label": "Ethical Thought and Equity and Their Importance in Decision Making (EETH)",
"courses": [
[
"PHL218",
"Ethics in Global Society"
],
[
"PHL260",
"Ethical Decision-Making & Problem-Solving"
],
[
"EDU203",
"Professional Responsibility and Ethics in Teaching"
],
[
"ENG300",
"Brave New Words: Writing for a Better World"
],
[
"ESPT315",
"Social, Ethical, and Legal Issues in Esports"
],
[
"GST247",
"Gender and Text"
],
[
"HIS249",
"The Common Good"
],
[
"HON202",
"Interdisciplinary Studies II"
],
[
"JUS360",
"Wrongful Convictions"
],
[
"LIT235",
"War Literature"
],
[
"LIT247",
"Gender and Text"
],
[
"PHL210",
"Introduction to Philosophy"
],
[
"PHL212",
"Introduction to Ethics"
],
[
"PHL220",
"Death and the Meaning of Life"
],
[
"PHL222",
"Happiness and the Good Life"
],
[
"PHL250",
"Information Ethics"
],
[
"PHL316",
"Business Ethics"
],
[
"PHL363",
"Environmental Ethics"
]
]
},
"ECCE": {
"label": "Creative and Critical Expression Across Diverse Social, Cultural, and Historical Contexts (ECCE)",
"courses": [
[
"HUM215",
"Culture and Creativity"
],
[
"HUM260",
"Creative Expression in Cultural Context"
],
[
"COM125",
"Dissecting Pop Culture"
],
[
"COM212",
"Public Speaking"
],
[
"COM244",
"Digital Video Production: Level I"
],
[
"FAS226",
"Digital Photography"
],
[
"FAS260",
"History of Architecture"
],
[
"FAS270",
"Introduction to Film History"
],
[
"FAS320",
"History of Design"
],
[
"FAS326",
"History of Photography"
],
[
"HON201",
"Interdisciplinary Studies I"
],
[
"HUM201",
"Humanities: Ancient to Renaissance"
],
[
"HUM202",
"Humanities: Renaissance to the Present"
],
[
"LIT229",
"World Mythology"
],
[
"LIT231",
"Nature Writers"
],
[
"LIT233",
"Banned Books"
],
[
"LIT237",
"Young Adult Literature"
],
[
"LIT243",
"Pop Fiction"
],
[
"LIT250",
"Introduction to Literary Studies"
],
[
"LIT328",
"Multi-Ethnic Literature: Describing the Hyphen"
],
[
"LIT335",
"Major Authors: American, British, or Global"
],
[
"LIT350",
"The Black Literary Tradition"
],
[
"MUS223",
"Appreciation and History of Music"
],
[
"MUS270",
"History of Jazz"
],
[
"MUS272",
"Film Music"
],
[
"MUS274",
"Video Game Music"
],
[
"MUS276",
"Women and Music"
],
[
"MUS278",
"American Popular Music: 1920-the present"
]
]
},
"EHPS": {
"label": "Historical Perspectives as Expressed and Lived by Various Past and/or Present Societies (EHPS)",
"courses": [
[
"HIS217",
"Diverse Historical Narratives"
],
[
"HIS262",
"Historical Literacy and Society"
],
[
"HIS220",
"Modern European History: 1890-Present"
],
[
"HIS222",
"War and Society: Antiquity to 1800"
],
[
"HIS223",
"Modern War & Society"
],
[
"HIS235",
"Modern Russia"
],
[
"HIS238",
"Modern Germany: 1871 - Present"
],
[
"HIS240",
"World War I"
],
[
"HIS241",
"World War II"
],
[
"HIS242",
"The Cold War"
],
[
"HIS245",
"United States History since 1945"
],
[
"HIS254",
"Civil Rights Movement"
],
[
"HIS259",
"Silk Roads and Samurai"
],
[
"HIS260",
"Modern China"
],
[
"HIS264",
"Modern Japan"
],
[
"JUS395",
"The Death Penalty"
],
[
"LIT318",
"World Literature"
],
[
"LIT360",
"Early British Literature"
],
[
"LIT361",
"Modern and Contemporary British Literature"
],
[
"LIT362",
"Early American Literature"
],
[
"LIT363",
"Modern American Literature"
],
[
"PHL323",
"Ancient Philosophy"
]
]
},
"ESMF": {
"label": "Scientific and Mathematical Fluencies and Their Importance in Evaluating Problems and Creating Solutions (ESMF)",
"courses": [
[
"SCI214",
"STEM and the Scientific Mindset"
],
[
"SCI260",
"STEM Principles and Problem-Solving"
],
[
"BIO101",
"Principles of Biology"
],
[
"BIO210",
"Introduction to Anatomy and Physiology"
],
[
"BIO215",
"People, Places, and Plagues"
],
[
"BIO302",
"Field Ornithology"
],
[
"CHM120",
"General Chemistry I"
],
[
"CIS135",
"Interactive Scripting for Business Applications"
],
[
"CIS209",
"Introduction to Robotics Applications"
],
[
"CIS213",
"Humanoid Robots"
],
[
"CIS214",
"Technology and Art"
],
[
"CIS252",
"AI and Robotics in K-12 Education"
],
[
"CIS255",
"Applied Data Structure and Database"
],
[
"CIS270",
"Web Design & Construction"
],
[
"CIS275",
"Artificial Intelligence for Real-World Applications"
],
[
"CS110",
"Fundamentals of Programming"
],
[
"CS113",
"Introduction to Programming"
],
[
"CSM199",
"The Built Environment"
],
[
"EDU255",
"AI and Robotics in K-12 Education"
],
[
"EG112",
"Engineering Design II"
],
[
"EG361",
"Introduction to Autonomous Robots"
],
[
"EG424",
"Industrial Robots"
],
[
"IT140",
"Introduction to Scripting"
],
[
"MAT107",
"Mathematical Knowledge for Teaching I"
],
[
"MAT108",
"Mathematical Knowledge for Teaching II"
],
[
"MAT115",
"Math and Society"
],
[
"MAT135",
"The Heart of Mathematics"
],
[
"MAT142",
"Precalculus with Limits"
],
[
"MAT160",
"Introduction to Game Theory"
],
[
"MAT215",
"Introduction to Mathematical Modeling"
],
[
"MAT222",
"Introduction to Combinatorics"
],
[
"MAT225",
"Calculus I: Single-Variable Calculus"
],
[
"MAT239",
"Mathematics for Computing"
],
[
"MAT240",
"Applied Statistics"
],
[
"MAT241",
"Modern Statistics with Software"
],
[
"MAT260",
"Cryptology"
],
[
"MAT275",
"Calculus II: Integration and Series"
],
[
"MAT299",
"Mathematical Proof and Problem Solving"
],
[
"MAT300",
"Applied Statistics II: Regression Analysis"
],
[
"PHL214",
"Formal Logic"
],
[
"PHY101",
"Principles of Physics"
],
[
"PHY215",
"Physics I"
],
[
"SCI218",
"Natural Resources"
]
]
},
"ESPE": {
"label": "Roles of Social, Political, Psychological, and Economic Contexts in Shaping the Self in Society (ESPE)",
"courses": [
[
"SCS215",
"Social Sciences and the Human Experience"
],
[
"SCS260",
"Social Issues and Decision-Making"
],
[
"ATH111",
"Introduction to Cultural Anthropology"
],
[
"COM220",
"Intercultural Communication"
],
[
"DEV106",
"Learner Development"
],
[
"DEV260",
"Culturally Responsive Citizen"
],
[
"ECO101",
"Economics of Social Issues"
],
[
"ECO201",
"Microeconomics"
],
[
"ECO202",
"Macroeconomics"
],
[
"ECO314",
"Labor Economics"
],
[
"ECO455",
"Experiential International Economics"
],
[
"ENV348",
"Environmental Law, Politics, and Sustainable Development"
],
[
"FIN250",
"Personal Financial Planning"
],
[
"FIN455",
"Experiential International Finance"
],
[
"GST100",
"Introduction to Women's Studies"
],
[
"GST335",
"Gender and Sport"
],
[
"HOS220",
"Geography of Global Cultures"
],
[
"JUS101",
"Introduction to Criminal Justice"
],
[
"JUS305",
"International Criminal Justice"
],
[
"JUS309",
"White Collar Crime"
],
[
"LIT239",
"Literature and the Mind"
],
[
"LIT241",
"Crime Literature"
],
[
"MKT205",
"Applied Marketing Strategies"
],
[
"MKT225",
"Digital Marketing"
],
[
"MKT345",
"Consumer Behavior"
],
[
"OL408",
"Building Diverse and Inclusive Organizations"
],
[
"POL210",
"American Politics"
],
[
"POL211",
"International Relations"
],
[
"POL213",
"World Politics"
],
[
"POL301",
"U.S. Foreign Policy"
],
[
"POL306",
"The American Legal Tradition"
],
[
"POL326",
"World Legal Traditions"
],
[
"POL348",
"Environmental Law, Politics, and Sustainable Development"
],
[
"POL378",
"The United Nations and Global Governance"
],
[
"PSY108",
"Introduction to Psychology"
],
[
"PSY225",
"Health Psychology"
],
[
"PSY302",
"Conspiracy Theory: Causes, Consequences, and Responses"
],
[
"PSY328",
"Theories of Personality"
],
[
"PSY355",
"Theories of Social Psychology"
],
[
"SNHU200",
"Intercultural Exploration"
],
[
"SNHU397",
"Global Inquiry Scholars of SNHU"
],
[
"SOC112",
"Introduction to Sociology"
],
[
"SOC213",
"Sociology of Social Problems"
],
[
"SOC214",
"World Sociology"
],
[
"SOC302",
"Conspiracy Theory: Causes, Consequences, and Responses"
],
[
"SOC317",
"Sociology of the Family"
],
[
"SOC320",
"Sociology of Gender"
],
[
"SPED106",
"Children with Exceptionalities"
],
[
"SPT333",
"Sport, Society, and Ethics"
],
[
"SPT335",
"Gender and Sport"
]
]
},
"CLME": {
"label": "Culmination Experience (CLME)",
"courses": [
[
"IDS405",
"Civic Responsibility for Social Change"
],
[
"IDS410",
"Problem Solving for Social Change"
],
[
"BIO360",
"Global Nutrition: Challenges and Opportunities"
],
[
"BIO431",
"Invasive Biology"
],
[
"CIS315",
"Information System Requirements and Design"
],
[
"ECO350",
"Economics of Nonprofit Organizations"
],
[
"ENG370",
"Writing with Digital Media"
],
[
"FAS301",
"Film and American Culture"
],
[
"FAS302",
"Gender and Film"
],
[
"FAS335",
"Romanticism to Impressionism"
],
[
"FAS345",
"Contemporary Art"
],
[
"FAS370",
"American Art"
],
[
"FAS380",
"Women, Art and Society"
],
[
"FAS390",
"Non-Western Art"
],
[
"HIS301",
"World History and Culture"
],
[
"HIS308",
"Case Studies in Revolution"
],
[
"HIS309",
"Dictators in the Modern Era"
],
[
"HIS321",
"The Ancient World of Greece and Rome"
],
[
"HIS330",
"Civil War and Reconstruction"
],
[
"HIS332",
"Colonial New England"
],
[
"HIS338",
"Young America"
],
[
"HIS357",
"American Slavery"
],
[
"JUS341",
"Restorative Justice"
],
[
"LIT399",
"Literature in the Digital Age"
],
[
"MAT434",
"Statistical Learning and Classification"
],
[
"MAT435",
"Mathematical Modeling: Construction and Validation"
],
[
"MAT440",
"BIG Problems in Mathematics"
],
[
"MUS376",
"Music, Gender and Society"
],
[
"OL218",
"Power of Questioning"
],
[
"PHL305",
"Animal Rights and Ethical Issues"
],
[
"PHL315",
"Philosophy of Love, Sex & Gender"
],
[
"SNHU398",
"Design Thinking and Learning Pedagogy Wolak Learning Fellows"
],
[
"SNHU399",
"Inquiry Scholars of SNHU"
],
[
"SNHU400",
"Advanced Design Thinking and Learning Fellows Pedagogy: Learning Fellows Edition"
],
[
"SOC324",
"Sociology of Crime and Violence"
],
[
"SOC326",
"Sociology of Deviant Behavior"
],
[
"SOC335",
"Technology and Social Change"
],
[
"SPT465",
"Global Sport Business"
]
]
}
};

// 1. Sources.
const school=readOr('school.json',null);if(!school)throw Error('SNHU kit missing');
const src=(id,title,capture,roles,edition,extra={})=>({id,title,capture:'content/source-captures/'+capture+'.txt',kind:'university',roles,checked:CHECKED,edition,recheckBy:RECHECK,...extra});
const S={bsbad:'snhu-catalog-fall-2026-bs-business-administration',bapsy:'snhu-catalog-fall-2026-ba-psychology',bsite:'snhu-catalog-fall-2026-bs-information-technologies',
 bshad:'snhu-catalog-fall-2026-bs-healthcare-administration',bscj:'snhu-catalog-fall-2026-bs-criminal-justice',gened:'snhu-catalog-fall-2026-general-education',buscore:'snhu-catalog-fall-2026-business-core',
 transfer:'snhu-catalog-fall-2026-transfer-credit-policy',cpl:'snhu-catalog-fall-2026-credit-for-prior-learning-policy',inst:'snhu-catalog-fall-2026-institutional-credit-policy',
 corner:'snhu-catalog-fall-2026-first-year-cornerstone-policy',encroach:'snhu-catalog-fall-2026-gen-ed-anti-encroachment-policy',genTransfer:'snhu-catalog-fall-2026-gen-ed-transfer-policy',
 degree:'snhu-catalog-fall-2026-degree-requirements-policy',tuition:'snhu-online-tuition-page',accred:'snhu-accreditations-page',cplPage:'snhu-credit-for-prior-learning-page',
 transferPage:'snhu-transferring-credits-page',
 pageBsbad:'snhu-page-bs-business-administration',pageBapsy:'snhu-page-ba-psychology',pageBsite:'snhu-page-bs-information-technologies',pageBshad:'snhu-page-bs-healthcare-administration',pageBscj:'snhu-page-bs-criminal-justice'};
const cat=(id,title,cap)=>src(id,'SNHU University Catalog (Fall 2026): '+title,cap,['curriculum','policy'],EDITION);
const pol=(id,title,cap)=>src(id,'SNHU University Catalog (Fall 2026): '+title,cap,['policy'],EDITION);
const web=(id,title,cap,roles)=>src(id,title,cap,roles,'snhu.edu page (web, undated), accessed 2026-12-03');
const newSources=[
 cat(S.bsbad,'Business Administration (BS) program requirements','7b5ac534366ce66f'),cat(S.bapsy,'Psychology (BA) program requirements','1617a11746cf5217'),
 cat(S.bsite,'Information Technologies (BS) program requirements','ced5a7c728afef5a'),cat(S.bshad,'Healthcare Administration (BS) program requirements','2e84dc3b3adcf519'),
 cat(S.bscj,'Criminal Justice (BS) program requirements','8b845e100c2402d5'),cat(S.gened,'General Education: The Commons (42 credits)','d09cac74e12ade10'),cat(S.buscore,'Business Core (30 credits)','777da9a5d0d358c5'),
 pol(S.transfer,'Transfer Credit policy','ca9d72a136821e52'),pol(S.cpl,'Credit for Prior Learning policy','c90dc7fd6e148ed2'),pol(S.inst,'Institutional Credit Requirements policy','130c3a681f287ed1'),
 pol(S.corner,'First Year Cornerstone policy','dd086b87882d638d'),pol(S.encroach,'General Education Anti-Encroachment policy','6f8e6a8a41d6854c'),pol(S.genTransfer,'General Education Transfer policy','ac50d2b691cb76ea'),
 pol(S.degree,'Degree and Certificate Requirements policy','b27a047866de2298'),
 web(S.tuition,'SNHU: Online tuition and financial aid (undergraduate cost per credit, conferral fee)','69542403f414284a',['pricing']),
 web(S.accred,'SNHU: Accreditations (New England Commission of Higher Education)','769bdc2e5bf2905a',['accreditation']),
 web(S.cplPage,'SNHU: Credit for prior learning (exams, Sophia, Study.com, StraighterLine; up to 90 transfer credits)','c32246e66a489455',['policy','transfer-equivalency']),
 web(S.transferPage,'SNHU: Transferring credits (up to 90 credits toward a bachelor’s)','bd7f00cec86ea83b',['policy']),
 web(S.pageBsbad,'SNHU: Online BS in Business Administration (cost per credit, term length)','3e29906183a363a5',['pricing','program-page']),
 web(S.pageBapsy,'SNHU: Online BA in Psychology (cost per credit, term length)','017fe49807be3f19',['pricing','program-page']),
 web(S.pageBsite,'SNHU: Online BS in Information Technologies (cost per credit, term length)','bac7635ce3646fcd',['pricing','program-page']),
 web(S.pageBshad,'SNHU: Online BS in Healthcare Administration (cost per credit, term length)','d7508cf094bba91c',['pricing','program-page']),
 web(S.pageBscj,'SNHU: Online BS in Criminal Justice (cost per credit, term length)','2b1a1ec01bc0a52b',['pricing','program-page'])];
const expSourceId=pid=>'snhu-cpl-experience-'+pid.toLowerCase();
for(const [pid,provider,code,title,,,,cap] of EXPERIENCES){
 newSources.push(src(expSourceId(pid),`SNHU Credit for Prior Learning catalog: ${provider} “${title}”`,cap,['transfer-equivalency'],EXP_EDITION));}
for(const s of newSources){
 const meta=JSON.parse(fs.readFileSync(path.join(root,s.capture.replace(/\.txt$/,'.json')),'utf8'));
 s.url=meta.url;s.documentSha256=meta.documentSha256||meta.sha256;s.captureSha256=meta.sha256;
 if(!meta.documentSha256)s.documentHashBasis=meta.contentType?.includes('json')?'sha256 of the captured catalog API response':'sha256 of the captured page text';
 const i=school.sources.findIndex(x=>x.id===s.id);if(i>=0)school.sources[i]=s;else school.sources.push(s);}
const caps={};const capText=id=>caps[id]??=norm(fs.readFileSync(path.join(root,school.sources.find(x=>x.id===id).capture),'utf8'));
const must=(id,text)=>{if(!capText(id).includes(norm(text)))throw Error(`Quote not in ${id}: ${text}`);return {sourceId:id,text};};
// Kuali course line: "<code></a> <!-- -->-<!-- --> <!-- --><title>" (the catalog API's own markup).
const kc=(id,code,title)=>must(id,`${code}</a> <!-- -->-<!-- --> <!-- -->${title}`);
const head=(id,label,credits)=>must(id,`${label}</span></h2></div><div><span>${credits}</span><span>Total Credits`);

const q={
 instTable:must(S.inst,'Minimum Institutional Credit Hours Required within the Major'),instBach:must(S.inst,"Bachelor's</td>"),instDef:must(S.inst,'Institutional credit hours are defined as learning experiences completed for credit through Southern New Hampshire University.'),
 degree120:must(S.degree,'A minimum of 120 credits of work in a bachelor’s degree program'),
 transferGrade:must(S.transfer,'Undergraduate courses accepted for transfer credit require a grade of “C-“ or higher.'),
 noDup:must(S.transfer,'Students cannot receive duplicate transfer credit.'),
 dupDef:must(S.transfer,'Duplicate transfer credit occurs when the content of two external courses has been equated to one SNHU course.'),
 official:must(S.transfer,'Only official transcripts are considered for transfer credit.'),
 minimums:must(S.transfer,'Regardless of the total number of transfer credits awarded, students must meet minimum degree, program and institutional credit requirements, as appropriate.'),
 cplAce:must(S.cpl,'SNHU recognizes the services of'),
 cplExam:must(S.cpl,'SNHU evaluates the results from nationally recognized external testing programs'),
 cplMin:must(S.cpl,"Regardless of the total number of credits awarded, students must meet minimum degree, program and institutional credit requirements, as appropriate."),
 cornerTransfer:must(S.corner,'Students with 12 or more transferrable credits should fulfill either Cornerstone Sustainability or Cornerstone Social Justice with a course considered a direct equivalency or completed as an institutional credit.'),
 cornerRest:must(S.corner,'The remaining 6 credits of Cornerstone Humanities, Social Justice, and Sustainability coursework may be fulfilled with General Education elective credits.'),
 cornerEquiv:must(S.corner,'one approved Mathematics course and two composition courses, either via transfer courses or through taking the courses at SNHU.'),
 encroach:must(S.encroach,'A student’s program may dictate the required Cornerstone Mathematics course and any two (2) additional courses in the Exploration section of the General Education program.'),
 genTransfer:must(S.genTransfer,'Transfer of general education credits from conferred associate degrees and other credits are assessed on a case-by-case basis.'),
 cplPage90:must(S.cplPage,'SNHU actually accepts up to 90 transfer credits toward your bachelor\'s – that\'s 75% of your program'),
 cplPageAdvisor:must(S.cplPage,'check with your academic advisor before completing an experience to find out if it can count toward your degree.'),
 cplPageProviders:must(S.cplPage,'Sophia Learning'),
 transfer90:must(S.transferPage,'you can transfer in up to 90 credits'),
 tuition:must(S.tuition,'$354/credit for undergraduate degrees'),
 tuitionText:must(S.tuition,'online undergraduate credits are $354 each, and you’ll need 60 credits for an associate degree and 120 for a bachelor’s.'),
 conferral:must(S.tuition,'All students who petition to graduate will be assessed a $100 conferral fee.'),
 neche:must(S.accred,'SNHU is accredited by the institutional accreditor the New England Commission of Higher Education (NECHE).'),
 gened42:head(S.gened,'Foundation Courses',18),genExpl:head(S.gened,'Exploration Courses',21),genCulm:head(S.gened,'Culmination',3),
 genExplElective:must(S.gened,'credit(s) from the following type of course(s): <div>EETH, ECCE, EHPS, ESMF, ESPE</div>'),
 genTotal:must(S.gened,'Grand Total Credits:<!-- --> <strong>42</strong>')};

// 2. Programs (catalog record order). A course entry is [code,title] or {any:[[code,title],...]} (“1 of the following”).
const BIZ=['ACC','ADV','BUS','CIS','ECO','ESPT','FIN','HOS','HRM','INT','MGT','MIS','MKT','OL','PAD','QSO','SB','SPT','TAX'];
const PROGRAMS=[
 {slug:'bs-business-administration',key:'bsbad',page:S.pageBsbad,title:'Bachelor of Science in Business Administration',kuali:'Business Administration (BS)',catalogCode:'BS.BAD',field:'business',fields:['business'],
  gen:{CMAT:[['MAT240','Applied Statistics']],ESPE:[['ECO201','Microeconomics']],EXPL1:[['ECO202','Macroeconomics']]},
  sections:[{id:'business-core',title:'Business Core (30 credits)',parent:'major',head:['Business Core',30],src:S.buscore,
    courses:[['ACC201','Financial Accounting'],['ACC202','Managerial Accounting'],['BUS206','Business Law I'],['BUS210','Managing and Leading in Business'],['BUS225','Critical Business Skills for Success'],['BUS400','Driving Business Opportunities'],['FIN320','Principles of Finance'],['INT220','Global Dimensions in Business'],['MKT205','Applied Marketing Strategies'],['QSO321','People, Planet, and Profit']]},
   {id:'major-electives',title:'Major Electives (15 credits)',parent:'major',head:['Major Electives or choose a Concentration',15],courses:[['OL215','Principles of Management']],
    slots:{count:4,upper:2,prefixes:BIZ,min:100,max:499,label:'Business major elective (ACC, BUS, FIN, MGT, MKT, OL, QSO and other listed prefixes, 100–499)',
     rule:'<span>12</span> credit(s) from <span>ACC,</span> <span>ADV,</span> <span>BUS,</span>',extraRules:['Minimum of <span>6</span> credits from courses numbered <span>300</span> to <span>499</span>','Maximum of 6 credits in any one prefix.'],
     note:'12 credits from the listed business prefixes (100–499), at least 6 of them at the 300–499 level and at most 6 in any one prefix.'}}],
  free:33},
 {slug:'ba-psychology',key:'bapsy',page:S.pageBapsy,title:'Bachelor of Arts in Psychology',kuali:'Psychology (BA)',catalogCode:'BA.PSY',field:'psychology',fields:['psychology','social-sciences'],
  gen:{CMAT:[['MAT240','Applied Statistics']]},
  sections:[{id:'major-courses',title:'Major Courses (27 credits)',parent:'major',head:['Major Courses',27],
    courses:[['PSY108','Introduction to Psychology'],['PSY211','Lifespan Development'],['PSY215','Psychology of Mental Health and Disorders'],['PSY328','Theories of Personality'],['PSY355','Theories of Social Psychology'],['PSY375','Cognition'],
     {any:[['PSY222','Research Methods'],['PSY224','Research II: Scientific Investigations']]},{any:[['PSY223','Research I: Statistics for Psychology'],['PSY260','Statistical Literacy in Psychology']]},{any:[['PSY444','Advanced Topics in Psychology'],['PSY491','Psychology and Social Change']]}]},
   {id:'major-electives',title:'Major Electives (12 credits)',parent:'major',head:['Major Electives or choose a Concentration',12],courses:[],
    slots:{count:2,upper:0,prefixes:['PSY'],min:200,max:499,exclude:['PSY222','PSY260'],label:'Psychology elective (PSY 200–499)',
     rule:'credit(s) from subject(s): <span>PSY</span> within the range of course numbers <span>200</span> - <span>499</span>, except:',note:'6 credits of PSY courses numbered 200–499 (not PSY222 or PSY260).'},
    slots2:{count:2,upper:0,prefixes:['BIO','BUS','CHM','COM','SNHU'],min:200,max:499,exclude:['COM212','COM213','COM220','COM320','COM321'],label:'Related elective (BIO, BUS, CHM, COM or SNHU 200–499)',
     rule:'credit(s) from subject(s): <span>BIO,</span> <span>BUS,</span> <span>CHM,</span> <span>COM,</span> <span>or SNHU</span> within the range of course numbers <span>200</span> - <span>499</span>, except:',note:'6 credits of BIO, BUS, CHM, COM or SNHU courses numbered 200–499 (not COM212, COM213, COM220, COM320 or COM321).'}}],
  free:39},
 {slug:'bs-information-technologies',key:'bsite',page:S.pageBsite,title:'Bachelor of Science in Information Technologies',kuali:'Information Technologies (BS)',catalogCode:'BS.ITE',field:'information-technology',fields:['information-technology','computer-science'],
  gen:{ESMF2:true},
  sections:[{id:'major-courses',title:'Major Courses (51 credits)',parent:'major',head:['Major Courses',51],
    courses:[{any:[['BUS210','Managing and Leading in Business'],['MGT200','Leadership and Team Building']]},{any:[['CIS255','Applied Data Structure and Database'],['CS231','Database Systems'],['DAD220','Introduction to Structured Database Environments']]},
     {any:[['CIS315','Information System Requirements and Design'],['IT304','Systems Requirements and Implementation Planning']]},{any:[['CIS335','Business Systems Applications'],['IT409','Impact of Systems on Organizations']]},
     {any:[['CIS410','Enterprise Systems'],['IT482','IT Operations and Systems Planning']]},{any:[['CS331','Computer Security'],['IT253','Computer Systems Security']]},
     ['IT140','Introduction to Scripting'],['IT200','Fundamentals of Information Technology'],['IT202','Computer Operating Systems'],['IT212','Introduction to Computer Networks'],['IT226','Communication in STEM Professions'],['IT272','Cross-Platform Technologies'],['IT313','Risk Management and Mitigation in System Design'],['IT423','Computing as a Service'],
     {any:[['IT221','Web-based Information Technology'],['IT260','Web-Oriented Services']]},{any:[['IT331','Human Factors in Information Technology'],['IT337','User-Centered Systems Design and Evaluation'],['IT355','Web and Mobile User Experience']]},
     {any:[['QSO340','Project Management'],['QSO345','Project Management for CAPM® Certification']]}]},
   {id:'major-electives',title:'Major Electives (15 credits)',parent:'major',head:['Major Electives or choose a Concentration',15],courses:[],
    slots:{count:5,upper:0,prefixes:['CIS','CS','CYB','DAD','DAT','GAM','IT','MAT','MIS'],min:200,max:499,label:'Technology major elective (CIS, CS, CYB, DAD, DAT, GAM, IT, MAT or MIS 200–499)',
     rule:'<span>15</span> credit(s) from <span>CIS,</span> <span>CS,</span> <span>CYB,</span> <span>DAD,</span> <span>DAT,</span> <span>GAM,</span> <span>IT,</span> <span>MAT,</span> <span>or MIS</span> within the <span>200</span> - <span>499</span> range',note:'15 credits from CIS, CS, CYB, DAD, DAT, GAM, IT, MAT or MIS courses numbered 200–499 (or SNHU495 Internship).'}}],
  free:12},
 {slug:'bs-healthcare-administration',key:'bshad',page:S.pageBshad,title:'Bachelor of Science in Healthcare Administration',kuali:'Healthcare Administration (BS)',catalogCode:'BS.HAD',field:'healthcare',fields:['healthcare','business'],
  gen:{CMAT:[['IHP340','Statistics for Healthcare Professionals']],ESMF:[['BIO210','Introduction to Anatomy and Physiology']],EXPL1:[['IT210','Business Systems Analysis and Design']]},
  sections:[{id:'major-courses',title:'Major Courses (45 credits)',parent:'major',head:['Major Courses',45],
    courses:[['BUS210','Managing and Leading in Business'],['HCM320','Healthcare Economics'],['HCM325','Healthcare Marketing'],['HCM340','Healthcare Delivery Systems'],['HCM345','Healthcare Reimbursement'],['HCM400','Healthcare Finance'],['HCM415','Healthcare Strategic Management and Policy'],['HCM440','Healthcare Research and Evaluation Methodologies'],['HCM490','Healthcare Administration Capstone'],['HRM200','Human Resource Functions'],['IHP330','Principles of Epidemiology'],['IHP410','Population Health and Cultural Competence'],['IHP420','Ethical and Legal Considerations of Healthcare'],['IHP430','Healthcare Quality Management'],['OL342','Organizational Behavior']]},
   {id:'major-electives',title:'Major Electives (9 credits)',parent:'major',head:['Major Electives or choose a Concentration',9],courses:[],
    slots:{count:3,upper:2,prefixes:['CHE','HCM','HIM','IHP','OL','PHE','QSO'],min:100,max:499,label:'Healthcare major elective (CHE, HCM, HIM, IHP, OL, PHE or QSO)',
     rule:'<span>9</span> credit(s) from <span>CHE,</span> <span>HCM,</span> <span>HIM,</span> <span>IHP,</span> <span>OL,</span> <span>PHE,</span> <span>or QSO</span> within the <span>100</span> - <span>499</span> range',extraRules:['Minimum of <span>6</span> credits from courses numbered <span>300</span> to <span>699</span>'],note:'9 credits from CHE, HCM, HIM, IHP, OL, PHE or QSO courses (100–499, or the listed graduate courses), at least 6 of them numbered 300 or above.'}}],
  free:24},
 {slug:'bs-criminal-justice',key:'bscj',page:S.pageBscj,title:'Bachelor of Science in Criminal Justice',kuali:'Criminal Justice (BS)',catalogCode:'BS.CJ',field:'criminal-justice',fields:['criminal-justice','social-sciences'],
  gen:{CMAT:[['MAT133','Introduction to Statistical Analysis'],['MAT240','Applied Statistics']]},
  sections:[{id:'major-courses',title:'Major Courses (39 credits)',parent:'major',head:['Major Courses',39],
    courses:[['CJ112','Introduction to Criminal Justice'],['CJ120','Cultural Awareness in Criminal Justice'],['CJ140','Communication Skills for Criminal Justice'],['CJ205','Policing in the United States'],['CJ207','The United States Judicial System'],['CJ210','The United States Correctional System'],['CJ230','Discretion in Criminal Justice'],['CJ305','Technology in Criminal Justice'],['CJ315','Victimology'],['CJ340','Criminology'],['CJ406','Contemporary Issues in Criminal Justice'],['CJ485','Problem Solving for Criminal Justice Professionals'],['SCS285','Research Literacy in Social Sciences']]},
   {id:'major-electives',title:'Major Electives (12 credits)',parent:'major',head:['Major Electives or choose a Concentration',12],courses:[],
    slots:{count:4,upper:3,prefixes:['ATH','CJ','COM','HSE','JUS','POL','PSY','SOC'],min:100,max:499,label:'Criminal justice major elective (ATH, CJ, COM, HSE, JUS, POL, PSY or SOC)',
     rule:'<span>12</span> credit(s) from <span>ATH,</span> <span>CJ,</span> <span>COM,</span> <span>HSE,</span> <span>JUS,</span> <span>POL,</span> <span>PSY,</span> <span>or SOC</span> within the <span>100</span> - <span>499</span> range',extraRules:['Minimum of <span>9</span> credits from courses numbered <span>300</span> to <span>499</span>'],note:'12 credits from ATH, CJ, COM, HSE, JUS, POL, PSY or SOC courses numbered 100–499, at least 9 of them at the 300–499 level.'}}],
  free:27}];
const num=code=>Number((code.match(/\d{3}/)||[0])[0]);
const prefixOf=code=>(code.match(/^[A-Z]+/)||[''])[0];
const isUpper=code=>num(code)>=300;
const idOf=code=>code.toLowerCase().replace(/[^a-z0-9]+/g,'-');

// Kuali stores “&” as “&amp;” in some titles; accept either spelling of the same catalog line.
const kcAny=(id,code,title)=>{for(const t of [title,title.replace(/&/g,'&amp;'),title.replace(/&/g,'\\u0026')]){if(capText(id).includes(norm(`${code}</a> <!-- -->-<!-- --> <!-- -->${t}`)))return {sourceId:id,text:`${code}</a> <!-- -->-<!-- --> <!-- -->${t}`};}throw Error(`Course line not in ${id}: ${code} ${title}`);};
const inst=(id,code,title)=>({code,title,credits:3,upper:isUpper(code),sourceIds:[id]});
const inline=c=>({inline:{id:'university-'+c.code.toLowerCase().replace(/[^a-z0-9]+/g,'-'),provider:'University',code:c.code,title:c.title,credits:c.credits,upper:Boolean(c.upper),creditSystem:'semester',creditOrigin:'institutional',sourceIds:[...c.sourceIds],evidence:'published'}});
const GEN=[['gen-csoj','CSOJ','Cornerstone Social Justice (CSOJ)','foundation'],['gen-chum','CHUM','Cornerstone Humanities (CHUM)','foundation'],
 ['gen-ceng-1','CENG1','Cornerstone English (CENG): first course','foundation'],['gen-ceng-2','CENG2','Cornerstone English (CENG): second course','foundation'],
 ['gen-cmat','CMAT','Cornerstone Math (CMAT)','foundation'],['gen-csst','CSST','Cornerstone Sustainability (CSST)','foundation'],
 ['gen-eeth','EETH','Exploration: Ethical Thought and Equity (EETH)','exploration'],['gen-ecce','ECCE','Exploration: Creative and Critical Expression (ECCE)','exploration'],
 ['gen-ehps','EHPS','Exploration: Historical Perspectives (EHPS)','exploration'],['gen-esmf','ESMF','Exploration: Scientific and Mathematical Fluencies (ESMF)','exploration'],
 ['gen-espe','ESPE','Exploration: Social, Political, Psychological and Economic Contexts (ESPE)','exploration'],
 ['gen-exploration-elective-1','EXPL1','Exploration elective (EETH, ECCE, EHPS, ESMF or ESPE) · course 1 of 2','exploration'],
 ['gen-exploration-elective-2','EXPL2','Exploration elective (EETH, ECCE, EHPS, ESMF or ESPE) · course 2 of 2','exploration'],
 ['gen-clme','CLME','Culmination Experience (CLME)','culmination']];
const EXPL_CATS=['EETH','ECCE','EHPS','ESMF','ESPE'];
const catList=key=>key==='CENG1'?GENED.CENG.courses.slice(0,2):key==='CENG2'?GENED.CENG.courses.slice(2,4):GENED[key]?.courses||[];
function buildProgram(p){
 const PS=S[p.key],req=[];
 const progQ={title:must(PS,p.kuali),total:must(PS,'Grand Total Credits:<!-- --> <strong>120</strong>'),gen:head(PS,'General Education Courses',42),free:head(PS,'Free Electives',p.free)};
 // General education (42).
 for(const [id,key,title,subgroup] of GEN){
  const dictated=p.gen[key]||(key==='EXPL1'&&p.gen.ESMF2?null:null);
  let options=[],quotes=[q.gened42],sourceIds=[S.gened],notes,area=true;
  const label=key.startsWith('CENG')?GENED.CENG.label:key.startsWith('EXPL')?null:GENED[key].label;
  if(label)quotes.push(must(S.gened,label));
  if(dictated){
   options=dictated.map(([c,t])=>inst(PS,c,t));quotes.push(...dictated.map(([c,t])=>kcAny(PS,c,t)),progQ.gen);sourceIds=[S.gened,PS,S.encroach];
   notes=key.startsWith('EXPL')?`The ${p.kuali} program names ${dictated.map(([c])=>c).join(' and ')} in General Education; the catalog lets a program dictate two Exploration courses, so this course fills one of the two Exploration elective spots.`
    :`The ${p.kuali} program names ${dictated.map(([c])=>c).join(' or ')} for this General Education category.`;
   quotes.push(q.encroach);
  }else if(key.startsWith('EXPL')&&p.gen.ESMF2&&key==='EXPL1'){
   options=GENED.ESMF.courses.map(([c,t])=>inst(S.gened,c,t));quotes.push(must(S.gened,GENED.ESMF.label),must(PS,'Take 2 courses'),q.genExplElective);sourceIds=[S.gened,PS];
   notes=`The ${p.kuali} program requires two Scientific and Mathematical Fluencies (ESMF) courses, so the second one fills an Exploration elective spot.`;
  }else if(key.startsWith('EXPL')){
   quotes.push(q.genExplElective);notes='Exploration electives: 6 credits from any of the five Exploration categories (EETH, ECCE, EHPS, ESMF, ESPE).';
  }else{
   options=catList(key).map(([c,t])=>inst(S.gened,c,t));quotes.push(...catList(key).slice(0,3).map(([c,t])=>kcAny(S.gened,c,t)));
   notes=`Any course the catalog lists for ${key.replace(/\d$/,'')}.`;
  }
  if(key==='CSOJ'||key==='CSST'||key==='CHUM'){quotes.push(q.cornerTransfer,q.cornerRest);sourceIds=[...new Set([...sourceIds,S.corner])];
   notes+=' First Year Cornerstone policy: with 12 or more transferable credits, CSST or CSOJ must be a direct equivalent or taken at SNHU; the other Cornerstone Humanities, Social Justice and Sustainability credits may be General Education electives.';}
  if(key==='CENG1'||key==='CENG2'||key==='CMAT'){quotes.push(q.cornerEquiv);sourceIds=[...new Set([...sourceIds,S.corner])];}
  const r={id,title:`${title}${dictated&&dictated.length===1?': '+dictated[0][0]+' '+dictated[0][1]:''}`,credits:3,category:'general',group:'general-education',subgroup,upper:false,institutionalOnly:false,sourceIds,quotes,notes};
  if(dictated&&dictated.length===1)r.code=dictated[0][0];
  if(options.length)r.institutionOptions=options;
  if(!r.code){r.areaRequirement=true;}
  if(key.startsWith('EXPL')&&!options.length){r.selectionRequired=true;}
  req.push(r);
 }
 // Major sections.
 const sections=[];
 for(const sec of p.sections){
  const ids=[],secSrc=sec.src||PS,secHead=sec.src?head(PS,sec.head[0],sec.head[1]):head(PS,sec.head[0],sec.head[1]);
  for(const entry of sec.courses){
   const alts=Array.isArray(entry)?[entry]:entry.any,first=alts[0][0];
   const r={id:idOf(alts.length>1?alts.map(([c])=>c).join('-or-'):first),title:alts.length>1?alts.map(([c,t])=>`${c} ${t}`).join(' or '):alts[0][1],credits:3,category:'major',group:sec.id,subgroup:sec.id,
    upper:alts.every(([c])=>isUpper(c)),institutionalOnly:false,sourceIds:[...new Set([PS,secSrc])],quotes:[secHead,...(sec.src?[head(secSrc,sec.head[0],sec.head[1])]:[]),...alts.map(([c,t])=>kcAny(secSrc,c,t))],
    institutionOptions:alts.map(([c,t])=>inst(secSrc,c,t)),notes:alts.length>1?'The catalog lists these as “1 of the following”.':'Required course.'};
   if(alts.length===1)r.code=first;
   req.push(r);ids.push(r.id);}
  for(const sl of [sec.slots,sec.slots2].filter(Boolean)){
   for(let i=1;i<=sl.count;i++){
    const upper=i<=sl.upper,base=sl===sec.slots2?'related-elective':'major-elective';
    const r={id:`${base}-${i}`,title:`${sl.label}${upper?', 300–499':''} · course ${i} of ${sl.count}`,credits:3,category:'major',group:sec.id,subgroup:base,upper,institutionalOnly:false,selectionRequired:true,allocationOf:base,
     sourceIds:[PS],quotes:[secHead,must(PS,sl.rule),...(sl.extraRules||[]).map(t=>must(PS,t))],notes:sl.note+(upper?' This spot is one of the upper-level (300+) credits the rule requires.':'')};
    req.push(r);ids.push(r.id);}}
  sections.push({id:sec.id,title:sec.title,parentId:'major',requirementIds:ids,sourceId:PS});
 }
 for(let i=1;i<=p.free/3;i++)req.push({id:`free-elective-${i}`,title:`Free elective · course ${i} of ${p.free/3}`,credits:3,category:'electives',group:'free-electives',subgroup:'free-electives',upper:false,institutionalOnly:false,selectionRequired:true,allocationOf:'free-electives',
  sourceIds:[PS,S.transfer],quotes:[progQ.free,q.minimums],notes:`Free electives (${p.free} credits): any college-level credit SNHU accepts.`});
 const total=req.reduce((n,r)=>n+r.credits,0);if(total!==120)throw Error(p.slug+' totals '+total);
 if(new Set(req.map(r=>r.id)).size!==req.length)throw Error('Duplicate requirement id in '+p.slug);
 const codes=req.filter(r=>r.code).map(r=>r.code);if(new Set(codes).size!==codes.length)throw Error('Duplicate code in '+p.slug+': '+codes.filter((c,i)=>codes.indexOf(c)!==i));
 sections.unshift({id:'general-education',title:'General Education: The Commons (42 credits)',parentId:'general',requirementIds:req.filter(r=>r.group==='general-education').map(r=>r.id),sourceId:S.gened});
 sections.push({id:'free-electives',title:`Free Electives (${p.free} credits)`,parentId:'elective',requirementIds:req.filter(r=>r.group==='free-electives').map(r=>r.id),sourceId:PS});
 return {req,sections,progQ};
}

// 3. Equivalencies: one row per SNHU Credit for Prior Learning entry, placed explicitly in each program.
const eq=readOr('equivalencies.json',{kind:'pathway-kit-equivalencies',version:1,school:ID,equivalencies:[]});
const lib=eq.conditionLibrary??={};
Object.assign(lib,{
 'snhu-cpl-catalog-award':'SNHU’s Credit for Prior Learning catalog lists this SNHU course award for the outside course or exam. SNHU applies it only after it receives the official transcript or score report, and each award counts once.',
 'snhu-advisor-first':'SNHU asks current students to check with their academic advisor before completing an experience to find out if it can count toward their degree.',
 'snhu-clep-score':'SNHU’s catalog lists a minimum CLEP score of 50 for this award.',
 'snhu-elective-placement':'Placed here as elective credit by DegreeSteps: SNHU’s catalog lists the award, but not where it lands in this program. Needs school confirmation.',
 'snhu-rule-placement':'Placed here because the awarded SNHU course appears to fit this requirement’s published prefix, level or category rule. Needs school confirmation.'});
eq.placementModes??={};
Object.assign(eq.placementModes,{
 'snhu-exact-named-course':{placementEvidence:{placementType:'exact-named-requirement',citeInOption:true}},
 'snhu-rule-placement':{set:{placementType:'rule-placement',evidence:'conditional'},appendConditionIds:['snhu-rule-placement'],placementEvidence:{placementType:'rule-placement',citeInOption:true}},
 'snhu-elective-placement':{set:{placementType:'elective',evidence:'conditional'},appendConditionIds:['snhu-elective-placement'],placementEvidence:{placementType:'free-elective',citeInOption:true}}});
eq.equivalencies=eq.equivalencies.filter(r=>r.mappingReviewId!==REVIEW);
const providerFile={Sophia:'sophia','Study.com':'study-com',StraighterLine:'straighterline','UPI Study':'upi-study',CLEP:'clep'};
const providers={};for(const [k,f] of Object.entries(providerFile))providers[k]=JSON.parse(fs.readFileSync(path.join(root,'content/pathway-kits/providers',f+'.json'),'utf8'));
const built=PROGRAMS.map(p=>({p,...buildProgram(p)}));
const rows=[],copied=new Set(school.sources.map(s=>s.id)),needSources=new Set(),seen=new Set(),stats={published:0,conditional:0,byProgram:{}};
const eleRe=/^([A-Z]+)(\d)ELE$/;
const fitsRule=(sl,code)=>{const m=code.match(eleRe),pre=m?m[1]:prefixOf(code),n=m?Number(m[2])*100:num(code);return sl.prefixes.includes(pre)&&n>=sl.min&&n<=sl.max&&!(sl.exclude||[]).includes(code);};
const turn={};
// One identity per provider course: a legacy title- or provider-coded entry gives way to the canonical ACE-style code with the same title and credits, so a course never gets two public pages.
const canonicalCode=(provider,code)=>{if(/^[A-Z]{4}-\d{4}$/.test(code))return code;const legacy=providers[provider].courses.find(c=>c.code===code);
 const same=providers[provider].courses.filter(c=>/^[A-Z]{4}-\d{4}$/.test(c.code)&&legacy&&c.title.toLowerCase()===legacy.title.toLowerCase()&&c.sourceCredits===legacy.sourceCredits);return same.length===1?same[0].code:code;};
for(let [pid,provider,code,title,award,awardTitle,minScore] of EXPERIENCES){
 code=canonicalCode(provider,code);
 const key=provider+'|'+code;if(seen.has(key))continue;seen.add(key);// a provider course listed twice keeps its first SNHU entry
 const course=providers[provider].courses.find(c=>c.code===code);if(!course||course.sourceCredits!==3)throw Error('Provider identity '+key);
 const ES=expSourceId(pid),quotes=[must(ES,title),kcAny(ES,award,awardTitle)];
 if(minScore)quotes.push(must(ES,`Earned a minimum of <span>${minScore} Score</span> to earn <span>3</span> credit(s) in`));
 const isEle=eleRe.test(award);
 const placements={},programs=[];
 for(const {p,req} of built){
  const PS=S[p.key];let target=null,mode=null;
  const named=r=>r.code===award||(r.institutionOptions||[]).some(c=>c.code===award);
  if(!isEle)target=req.find(r=>r.category==='major'&&named(r))||req.find(r=>r.category==='general'&&named(r));
  if(target)mode='snhu-exact-named-course';
  if(!target){for(const sec of p.sections)for(const [sl,base] of [[sec.slots,'major-elective'],[sec.slots2,'related-elective']]){if(target||!sl||!fitsRule(sl,award))continue;
   const up=isEle?false:isUpper(award),cands=req.filter(r=>r.allocationOf===base&&(up||!r.upper));if(!cands.length)continue;
   const k=p.slug+base+(up?'u':'');turn[k]=(turn[k]||0)+1;target=cands[(turn[k]-1)%cands.length];mode='snhu-rule-placement';}}
  if(!target&&!isEle){const open=req.filter(r=>r.id.startsWith('gen-exploration-elective')&&!r.institutionOptions);
   if(open.length&&EXPL_CATS.some(c=>GENED[c].courses.some(([x])=>x===award))){const k=p.slug+'expl';turn[k]=(turn[k]||0)+1;target=open[(turn[k]-1)%open.length];mode='snhu-rule-placement';}}
  if(!target){const free=req.filter(r=>r.allocationOf==='free-electives'),k=p.slug+'free';turn[k]=(turn[k]||0)+1;target=free[(turn[k]-1)%free.length];mode='snhu-elective-placement';}
  placements[p.slug]={requirementId:target.id};programs.push(p.slug);
  (target.optionRows??=[]).push(`${'snhu-cpl-'+slugify(provider)+'-'+slugify(code)}@${mode}`);
  const pub=mode==='snhu-exact-named-course';stats[pub?'published':'conditional']++;const b=stats.byProgram[p.slug]??={published:0,conditional:0};b[pub?'published':'conditional']++;
 }
 const conds=['snhu-cpl-catalog-award','snhu-advisor-first',...(minScore?['snhu-clep-score']:[])];
 rows.push({id:'snhu-cpl-'+slugify(provider)+'-'+slugify(code),status:'published',provider,code,credits:3,creditSystem:'semester',sourceIds:[ES,S.cpl,S.cplPage],evidence:isEle?'conditional':'published',evidenceType:'official-receiving-school-equivalency',
  creditOrigin:'alternative',sourceType:'alternative',conditionIds:conds,mappingChecked:CHECKED,mappingReviewId:REVIEW,quotes:[...quotes,q.cplAce,q.cplPageAdvisor],scope:{programs},placements,
  receivingCode:award,receivingTitle:awardTitle,
  extra:{upper:isUpper(award)&&!isEle,receivingClassification:isEle?'Elective award (as SNHU’s catalog lists it)':(isUpper(award)?'Upper level (SNHU course number 300+)':'Lower level (SNHU course number below 300)'),snhuExperienceTitle:title,
   placementBasis:`SNHU’s Credit for Prior Learning catalog awards ${award} ${awardTitle} for ${provider} “${title}”.`,...(minScore?{minScore}:{})}});
 for(const id of course.identitySourceIds||[])if(!copied.has(id))needSources.add(id);
}
function slugify(s){return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}
// Requirements without placed rows still list their SNHU courses; explicit optionRows keep older imported rows out of these programs.
for(const {req} of built)for(const r of req){r.optionRows=[...(r.optionRows||[]),...(r.institutionOptions||[]).map(inline)];
 // A choice no outside course or named SNHU course fills is an open slot: the student picks an approved course (docs/pathway-factory.md, Open slots).
 if(r.selectionRequired&&!r.optionRows.length){
  const base=r.title.replace(/ · course \d+ of \d+$/,'').replace(/, 300–499$/,''),label=r.upper?`${base} (upper level, 300–499)`:base;
  for(const k of ['selectionRequired','allocationOf','areaRequirement','optionRows','institutionOptions','code'])delete r[k];
  r.slot={kind:r.category==='general'?'gen-ed':r.category==='electives'?'free-elective':'major-elective',label};}}
eq.equivalencies.push(...rows);

// 4. Program files, school routes and estimate rates.
const PAGE={bsbad:S.pageBsbad,bapsy:S.pageBapsy,bsite:S.pageBsite,bshad:S.pageBshad,bscj:S.pageBscj};
const programQuotes=[];
school.checkedOn=CHECKED;
school.publish??={path:'content/curricula/snhu-pathway-kit.json'};
school.programOrder??=[];school.programDefaults??={format:'Online',modalities:['online'],paceModel:'course-term'};school.routes??=[];
for(const {p,req,sections,progQ} of built){
 const PS=S[p.key],PG=PAGE[p.key];
 const term=must(PG,'Term length 8 weeks'),cost=must(PG,'Cost per credit $354'),pageTransfer=must(PG,'SNHU allows you to transfer in up to 90 credits, requiring a minimum of 30 credits to be taken at SNHU');
 const mf={
  catalogYear:'2026-2027',
  catalogIdentity:{kind:'reviewed-current-catalog',label:`SNHU University Catalog - Fall 2026: ${p.kuali} (${p.catalogCode})`,sourceUrl:'https://www.snhu.edu/admission/academic-catalogs',checkedOn:CHECKED},
  defaultProviders:['Sophia','Study.com','StraighterLine','CLEP'],
  institutionMinCredits:30,upperMinCredits:0,majorMinInstitutionCredits:12,
  policyEvidence:{
   externalMaxCredits:{value:90,creditSystem:'semester',derived:true,sourceIds:[S.inst,S.transferPage,S.cplPage,PG],quotes:[q.instTable,q.instBach,q.transfer90,q.cplPage90,pageTransfer],scope:'SNHU accepts up to 90 transfer credits toward a 120-credit bachelor’s; the Institutional Credit Requirements policy requires 30 institutional credits, 12 of them in the major.'},
   institutionMinCredits:{value:30,creditSystem:'semester',sourceIds:[S.inst,PG],quotes:[q.instTable,q.instBach,q.instDef,pageTransfer],scope:'At least 30 credits through SNHU, including at least 12 within the major.'},
   upperMinCredits:{value:0,creditSystem:'semester',sourceIds:[S.degree,PS],quotes:[q.degree120,progQ.total],scope:'This review found no university-wide upper-division credit minimum for SNHU bachelor’s degrees; where the program sets 300-level minimums for major electives, those spots are marked upper level.'},
   alternativeMaxCredits:{value:null,status:'no-separate-limit-published',sourceIds:[S.cpl,S.inst],quotes:[q.cplMin,q.instTable],checkedOn:CHECKED,scope:'Credit for Prior Learning has no separate cap for bachelor’s degrees (the 25% limit applies only to programs of 30 credits or fewer); the 30-credit institutional requirement still applies.'}},
  pricing:{model:'per-credit',amount:354,period:'credit',currency:'USD',fees:[{id:'conferral-fee',label:'Conferral fee',amount:100,per:'degree',currency:'USD'}],
   sourceIds:[S.tuition,PG],sourceUrl:'https://www.snhu.edu/tuition-and-financial-aid/online',checkedOn:CHECKED,quotes:[q.tuition,q.tuitionText,q.conferral,cost],
   notes:['Estimate: $354 per credit for online undergraduate courses, plus the $100 conferral fee when you petition to graduate.','Grants, scholarships, military and partner rates are not applied.'],
   exclusions:['Textbooks and course materials are not included.','Outside-provider subscriptions and exam fees are estimated separately.']},
  policySourceIds:[S.transfer,S.cpl,S.inst,S.corner,S.encroach,S.genTransfer,S.degree],
  coverage:'complete',completeExecutablePathway:false,
  coverageLabel:`Complete 120-credit ${p.title} ledger from SNHU’s Fall 2026 catalog, with outside options only from SNHU’s own Credit for Prior Learning catalog.`,
  curriculumSections:sections,
  rulesNotes:[
   'Credits are semester credits.',
   'Outside options come only from SNHU’s Credit for Prior Learning (Experiences) catalog. When the awarded SNHU course is one this program names, the option is a school-published match; elective and rule-based placements need SNHU’s confirmation.',
   'SNHU awards no duplicate transfer credit: two outside courses that equal the same SNHU course count once.',
   'At least 30 credits must be SNHU institutional credit, including 12 in the major; up to 90 transfer credits can apply.',
   'First Year Cornerstone: with 12 or more transferable credits, meet Cornerstone Sustainability or Cornerstone Social Justice with a direct equivalent or an SNHU course.',
   ...(p.key==='bshad'?['SNHU’s Degree and Certificate Requirements policy requires a grade of B- or better in all NUR and IHP required program courses.']:[]),
   'Cost and pace are estimates: $354 per credit (online undergraduate) and 8-week terms.'],
  unresolved:[],
  policyReview:[{field:'alternativeMaxCredits',status:'resolved',resolution:'no-separate-limit-published',sourceIds:[S.cpl,S.inst],quotes:[q.cplMin,q.instTable],checkedOn:CHECKED,message:'SNHU publishes no separate Credit for Prior Learning cap for bachelor’s degrees; the 30-credit institutional requirement limits outside credit to 90 of 120.'}]};
 const program={kind:'pathway-kit-program',version:1,slug:p.slug,modelId:`curriculum-${ID}-${p.slug}`,routeIds:[`${ID}-${p.slug}`],title:p.title,level:'bachelor',catalog:`SNHU University Catalog - Fall 2026 (${p.catalogCode})`,totalCredits:120,
  review:{status:'reviewed',reviewer:'Grok Bot (research round 2)',reviewedOn:CHECKED},
  policies:{transferMaxCredits:{value:90,creditSystem:'semester',derived:true,sourceIds:[S.inst,S.transferPage,PG],quotes:[q.instTable,q.transfer90,pageTransfer]},
   oneAwardPerSourceCourse:{value:true,basis:'SNHU does not award duplicate transfer credit, so each outside course in this plan counts for one requirement.',sourceIds:[S.transfer],quotes:[q.noDup,q.dupDef]}},
  quotes:[progQ.title,progQ.total,progQ.gen,progQ.free,q.degree120,q.instTable,q.official,q.transferGrade,q.noDup,q.minimums,q.cplExam,q.genTransfer,q.neche,term],
  modelFields:mf,requirements:req};
 write(`programs/${p.slug}.json`,program);
 if(!school.programOrder.includes(p.slug))school.programOrder.push(p.slug);
 const route={id:`${ID}-${p.slug}`,title:p.title,school:school.name,schoolId:ID,level:'bachelor',modalities:['online'],field:p.field,fields:p.fields,goals:['any-degree','career-growth','change-career'],paceModel:'course-term',
  url:JSON.parse(fs.readFileSync(path.join(root,school.sources.find(s=>s.id===PG).capture.replace(/\.txt$/,'.json')),'utf8')).url,sourceId:PS,degreeCredits:120,creditUnit:'semester',status:'listed',checkedOn:CHECKED};
 {const i=school.routes.findIndex(r=>r.id===route.id);if(i>=0)school.routes[i]=route;else school.routes.push(route);}
}
if(needSources.size){const kits=fs.readdirSync(path.join(root,'content/pathway-kits'));
 for(const id of needSources){let found=null;for(const k of kits){const f=path.join(root,'content/pathway-kits',k,'school.json');if(k===ID||!fs.existsSync(f))continue;const s=JSON.parse(fs.readFileSync(f,'utf8')).sources?.find(x=>x.id===id);if(s){found={...s,copiedFor:REVIEW+':provider-identity'};break;}}
  const inProvider=Object.values(providers).some(pr=>pr.sources?.some(s=>s.id===id));if(found&&!inProvider){school.sources.push(found);copied.add(id);}}}
write('school.json',school);
{const head=JSON.stringify({...eq,equivalencies:'__ROWS__'},null,2);fs.writeFileSync(path.join(kitDir,'equivalencies.json'),head.replace('"__ROWS__"','[\n'+eq.equivalencies.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]')+'\n');}
console.log(JSON.stringify({programs:built.map(b=>b.p.slug),rows:rows.length,placements:stats,copiedIdentitySources:[...needSources]}));

// 5. Estimate rate entry: $354 per credit, $100 conferral fee, 8-week terms.
{const f=path.join(root,'content/estimates/plan-estimate-rates.json');const rates=JSON.parse(fs.readFileSync(f,'utf8'));
 const tm=JSON.parse(fs.readFileSync(path.join(root,'content/source-captures/69542403f414284a.json'),'utf8'));
 const source={id:'snhu-online-tuition-2026-27',title:'SNHU: Online tuition and financial aid (undergraduate $354 per credit; $100 conferral fee)',url:tm.url,checkedOn:CHECKED,capture:'content/source-captures/69542403f414284a.txt',sha256:tm.sha256,edition:'snhu.edu page (web, undated), accessed 2026-12-03',recheckBy:RECHECK,
  quotes:[q.tuition.text,q.tuitionText.text,q.conferral.text]};
 const entry={id:'snhu-online-2026-27-bachelors',modelIds:built.map(b=>`curriculum-${ID}-${b.p.slug}`),school:school.name,modality:'online',creditSystem:'semester',degreeUnits:120,catalogs:['2026-2027'],
  tuition:{type:'per-credit',rate:354},feesPerUnit:0,feesPerTerm:0,oneTimeFees:100,
  feeBreakdown:[{label:'Conferral fee',amount:100,frequency:'one-time'}],
  pace:{min:3,max:6,defaultMin:6,defaultMax:6},termLabel:'8-week term',termMonths:1.84615385,sourceIds:[source.id],
  missing:['Uses SNHU’s standard $354 per-credit online undergraduate tuition. Grants, scholarships, military and partner rates are not applied.','Textbooks and course materials are not included.',
   'SNHU online undergraduate terms are 8 weeks; the default pace assumes two 3-credit courses per term.']};
 const si=rates.sources.findIndex(s=>s.id===source.id);if(si>=0)rates.sources[si]=source;else rates.sources.push(source);
 const ei=rates.entries.findIndex(r=>r.id===entry.id);if(ei>=0)rates.entries[ei]=entry;else{const gi=rates.entries.findIndex(r=>/^phoenix-.*-graduate-/.test(r.id));if(gi>=0)rates.entries.splice(gi,0,entry);else rates.entries.push(entry);}
 fs.writeFileSync(f,JSON.stringify(rates,null,2)+'\n');}
