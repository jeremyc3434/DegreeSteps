# Student-discussion themes, batch research. Reddit threads were found through public web search (search results show post/comment text);
# every quote is copied exactly from the retrieved text. Usernames are never recorded.
R='https://www.reddit.com/r/'
DF='https://www.degreeforum.net/mybb/Thread-'
SCHOOLS={}
def school(sid,reviewed,themes=None,searched=None):
    SCHOOLS[sid]={'reviewed':reviewed,'themes':themes or [],'searched':searched or ['Reddit (public threads found through web search)']}

school('university-of-phoenix',[
 (R+'careeradvice/comments/1j462o3/real_talk_do_employers_actually_care_about/','Real talk: do employers actually care about University of Phoenix degrees?','2025-03-05'),
 (R+'Veterans/comments/12sz8r0/asking_for_a_friend_about_university_of_phoenix/','Asking for a friend about University of Phoenix','2023-04-20'),
 (R+'Accounting/comments/1ta9jwh/bachelors_in_accounting_from_uopx/','Bachelors in Accounting from UOPX','2026-05-11'),
 (R+'Accounting/comments/119u3hn/is_university_of_phoenix_a_waste_of_time/','Is University of Phoenix a waste of time?',None),
 (R+'college/comments/1314hcu/experiences_with_univ_of_phoenix_univ_of_north/','Experiences with Univ of Phoenix/ Univ of North Dakota online courses?','2023-04-27'),
],[
 ('Employers often weigh experience over the school','mixed','Several students and hiring managers say skills and experience count for more than where the degree is from, especially later in a career.',[
  (R+'careeradvice/comments/1j462o3/real_talk_do_employers_actually_care_about/','most employers care way more about your actual skills and experience than where you got your degree from'),
  (R+'Veterans/comments/12sz8r0/asking_for_a_friend_about_university_of_phoenix/','I hire based on what the person is able to do, not their educational pedigree.')]),
 ('The school’s reputation can still be a drawback','concern','Others say the name can hurt, particularly for a first job or in fields where the school’s reputation is well known.',[
  (R+'careeradvice/comments/1j462o3/real_talk_do_employers_actually_care_about/','Realer talk: if it is your first or second job out of college, yes it very much matters.'),
  (R+'Veterans/comments/12sz8r0/asking_for_a_friend_about_university_of_phoenix/','Is embarrassing in my field and profession due to its reputation, but might not be a problem in other circles.')]),
 ('Transfer to other schools may not work, especially in business','concern','Students warn that other colleges may not accept the credits, and in accounting they point to the lack of AACSB business accreditation.',[
  (R+'Accounting/comments/1ta9jwh/bachelors_in_accounting_from_uopx/','University of Phoenix is not AACSB accredited, so your business and accounting credits may not event transfer.'),
  (R+'college/comments/1314hcu/experiences_with_univ_of_phoenix_univ_of_north/','Their completed credits are not always accepted for transfer by other universities')]),
])

school('umass-global',[
 (R+'UMassGlobalOnline/comments/1l0hevi/is_umass_global_worth_it/','Is UMass Global worth it?','2025-06-01'),
 (R+'UMassGlobalOnline/comments/1lzehkz/how_fast_can_you_go_on_mypath/','How fast can you go on MyPath','2025-07-14'),
 (R+'UMassGlobalOnline/comments/1h2i4dj/this_school_aint_it/','This School Ain\'t It','2024-11-29'),
 (R+'UMassGlobalOnline/comments/1nn3q3k/just_finished_my_degree_and/','Just finished my degree and….','2025-09-21'),
 (R+'UMassGlobalOnline/comments/1loeqen/problems_with_umass/','Problems with UMass','2025-06-30'),
],[
 ('Self-paced MyPath can be fast and low cost','praise','Students who finished describe moving through the self-paced competencies quickly for a low total cost.',[
  (R+'UMassGlobalOnline/comments/1l0hevi/is_umass_global_worth_it/','The mypath is extremely self paced and fully self motivating.'),
  (R+'UMassGlobalOnline/comments/1lzehkz/how_fast_can_you_go_on_mypath/','You can finish really really fast.')]),
 ('Going fast is demanding, and courses unlock in steps','mixed','Fast finishers describe very long study days, and note that only a few courses open at a time while work waits for grading.',[
  (R+'UMassGlobalOnline/comments/1l0hevi/is_umass_global_worth_it/','It was absolutely brutal, but it was so worth it.'),
  (R+'UMassGlobalOnline/comments/1lzehkz/how_fast_can_you_go_on_mypath/','They can only unlock so much at once.')]),
 ('Little instructor interaction or feedback','concern','A recurring complaint is that learning is on your own, with instructors mainly grading and feedback that is thin.',[
  (R+'UMassGlobalOnline/comments/1h2i4dj/this_school_aint_it/','classes are no longer instructor led'),
  (R+'UMassGlobalOnline/comments/1lzehkz/how_fast_can_you_go_on_mypath/','Minimal support/interaction.'),
  (R+'UMassGlobalOnline/comments/1nn3q3k/just_finished_my_degree_and/','I never had any feedback that was substantial or helped increase learning or understanding.')]),
 ('Support depends on who you get','mixed','Some students describe proactive advisers or helpful instructors; others describe administrative problems.',[
  (R+'UMassGlobalOnline/comments/1loeqen/problems_with_umass/','She takes a proactive approach anticipating my needs before I even realize them.'),
  (R+'UMassGlobalOnline/comments/1h2i4dj/this_school_aint_it/','There are a few good ones left from the Brandman era (I started my degree with them).')]),
])

school('columbia-southern',[
 (R+'ColumbiaSouthern/comments/1kchayd/columbia_southern_university/','Columbia Southern University','2025-05-01'),
 (R+'ColumbiaSouthern/comments/17n88xq/class_of_23/','Class of \'23!','2023-11-03'),
 (R+'Firefighting/comments/1gqrqc1/online_bachelors_in_fire/','Online Bachelors in Fire','2024-11-16'),
 (R+'SafetyProfessionals/comments/1nc6zj0/columbia_southern/','Columbia Southern','2025-09-09'),
],[
 ('Affordable, pay per class and transfer-friendly','praise','Students highlight the price, paying per class rather than per term, and generous transfer of outside credit.',[
  (R+'ColumbiaSouthern/comments/1kchayd/columbia_southern_university/','it\'s reasonably affordable, you pay per class (not per term), it\'s fully online, and it\'s very transfer-friendly.'),
  (R+'Firefighting/comments/1gqrqc1/online_bachelors_in_fire/','It’s a less expensive alternative that you will get what you put in.')]),
 ('Eight-week classes with steady weekly writing','mixed','Courses run in short sessions with weekly assignments; several describe a lot of papers in a fixed APA format.',[
  (R+'ColumbiaSouthern/comments/1kchayd/columbia_southern_university/','Each course runs for 8 weeks, and new terms start almost every month.'),
  (R+'SafetyProfessionals/comments/1nc6zj0/columbia_southern/','Just lots and lots of 2-4 page papers.')]),
 ('One class at a time is easier alongside work','mixed','Working students say they started with two classes and moved to one to manage time and cost.',[
  (R+'ColumbiaSouthern/comments/1kchayd/columbia_southern_university/','Going forward, I’ll stick to 1 class at a time.'),
  (R+'ColumbiaSouthern/comments/17n88xq/class_of_23/','I started out taking 2 classes at a time but dropped to one at a time to control expenses.')]),
 ('Instructor and discussion quality varies','mixed','Some call the discussion boards weak, while others report no problems with courses or instructors.',[
  (R+'SafetyProfessionals/comments/1nc6zj0/columbia_southern/','the discussion assignments were pretty weak.'),
  (R+'ColumbiaSouthern/comments/17n88xq/class_of_23/','I have had zero issues with the courses or the instructors.')]),
])

school('capella',[
 (R+'CapellaUniversity/comments/1mopxb0/flexpath_bs_in_psychology_finished/','Flexpath BS in Psychology - Finished','2025-08-13'),
 (R+'CapellaUniversity/comments/1wlthkc/flexpath_for_bs_healthcare_administration/','Flexpath for BS Healthcare Administration','2026-09-20'),
 (R+'CapellaUniversity/comments/1ibsnjb/im_wanting_to_become_a_bcba_but_only_have/','I’m wanting to become a BCBA but only have associates how good is this college and how fast can I get my bachelors','2025-01-28'),
 (R+'education/comments/poo9b6/is_capella_university_a_scam/','Is Capella University a scam?','2021-09-15'),
],[
 ('FlexPath can be fast for motivated, experienced students','praise','Students who finished describe completing a bachelor’s in one billing cycle or a few terms, mostly with transfer credit, prior experience and long study hours.',[
  (R+'CapellaUniversity/comments/1wlthkc/flexpath_for_bs_healthcare_administration/','I transferred the max amount of credits I could, which included 3 Sophia courses, and was able to finish in 1 billing cycle.'),
  (R+'CapellaUniversity/comments/1ibsnjb/im_wanting_to_become_a_bcba_but_only_have/','If you take a flexpath program and are incredibly motivated and work it like a job you can certainly finish in a few 12-week terms.')]),
 ('Coursework is mostly papers','mixed','Several describe assessments as writing papers with a few presentations rather than exams.',[
  (R+'education/comments/poo9b6/is_capella_university_a_scam/','Most of the coursework is writing papers, which I quickly got much better at.'),
  (R+'CapellaUniversity/comments/1wlthkc/flexpath_for_bs_healthcare_administration/','The program is mainly papers with a few PowerPoints, some of which may need audio on them.')]),
 ('Feedback and support can be thin','concern','Some students say feedback is sparse or not detailed, and that the format suits people who are comfortable teaching themselves.',[
  (R+'CapellaUniversity/comments/1mopxb0/flexpath_bs_in_psychology_finished/','I don’t feel I’ve received much feedback'),
  (R+'education/comments/poo9b6/is_capella_university_a_scam/','The teachers respond to questions but are not very detailed.')]),
 ('Opinions on cost are split','mixed','Some students call the tuition worth it; others say it is expensive compared with other schools.',[
  (R+'CapellaUniversity/comments/1mopxb0/flexpath_bs_in_psychology_finished/','Overall it was an enjoyable experience and worth the tuition cost.'),
  (R+'CapellaUniversity/comments/1ibsnjb/im_wanting_to_become_a_bcba_but_only_have/','It’s expensive and not worth it.')]),
])

school('apus',[
 (R+'nationalguard/comments/14f90cz/amu_college/','AMU college','2023-06-21'),
 (R+'Military/comments/jl3iym/anyone_taken_criminal_justice_bachelors_of/','Anyone taken criminal justice bachelor\'s of science at APUS?','2020-10-30'),
 (R+'education/comments/1li172l/american_public_university/','American Public University','2025-06-22'),
],[
 ('An accredited degree, but not a highly regarded name','mixed','Students say it is accredited and checks the degree box, while some advise comparing online programs at traditional universities.',[
  (R+'nationalguard/comments/14f90cz/amu_college/','you will check that degree box and it is accredited and that might be enough.'),
  (R+'education/comments/1li172l/american_public_university/','There are lots of online programs available at traditional universities. I would go that route over a for profit school.')]),
 ('Best fit is military use and some career fields','mixed','Service members and graduates describe it as useful for promotion or entry into a field, with a mixed view beyond that.',[
  (R+'Military/comments/jl3iym/anyone_taken_criminal_justice_bachelors_of/','Courses were decent. I learned the lingo I needed to land an entryish level job in the field, and worked my way up from there.'),
  (R+'education/comments/1li172l/american_public_university/','I used them to get my bachelor\'s while on active duty.'),
  (R+'nationalguard/comments/14f90cz/amu_college/','I would avoid AMU unless you only want to use your degree for military promotions.')]),
])

D='https://www.degreeforum.net/mybb/Thread-'
school('excelsior',[
 (D+'Excelsior-University-Fixed-Rate-Tuition','Excelsior University - Fixed Rate Tuition','2025-12-18'),
 (D+'Computer-Science-in-EU','Computer Science in EU','2024-06-27'),
 (D+'New-to-excelsior-what-to-expect','New to excelsior what to expect','2023-01-08'),
 (D+'Is-there-anything-else-I-could-fill-in-with-Sophia','Is there anything else I could fill in with Sophia?','2022-05-20'),
 (D+'I-need-some-help-with-the-official-transcript','I need some help with the official transcript','2023-02-24'),
 (D+'Excelsior-Bachelor%E2%80%99s-LA','Excelsior Bachelor’s LA','2022-09-22'),
 (D+'Principles-of-Management-CLEP-vs-Sophia-for-EU','Principles of Management CLEP vs Sophia for EU','2022-08-24'),
 (D+'Roadmap-needed-for-BS-Psychology-Excelsior-college','Roadmap needed for BS Psychology | Excelsior college','2022-04-15'),
],[
 ('Accepts a large amount of outside credit','praise','Students planning degrees note that most of the program can come from transfer credit, with a few required courses taken at the college.',[
  (D+'Computer-Science-in-EU','They allow a transfer of up to 113 credits, which is quite generous.'),
  (D+'Roadmap-needed-for-BS-Psychology-Excelsior-college','You can transfer in up to 113 credits (everything except the cornerstone, capstone, and Information Literacy)')]),
 ('Upper-level credit and course rules need planning','mixed','Students warn that upper-level credit requirements and specific course lists limit which outside courses count.',[
  (D+'Excelsior-Bachelor%E2%80%99s-LA','Excelsior requires at least 30 UL credits. Sophia only has 2 or 3 courses (6 or 9 credits) that Excelsior would consider to be UL.'),
  (D+'Principles-of-Management-CLEP-vs-Sophia-for-EU','EU generally goes by ACE recommendations, and that\'s not ACE-recommended as UL.'),
  (D+'Computer-Science-in-EU','A general issue with Excelsior undergraduate degrees outside liberal arts and business in the past has been hyper-specific course requirements')]),
 ('Often compared with TESU','mixed','Forum members frequently weigh it against Thomas Edison State University when planning a transfer-heavy degree.',[
  (D+'Excelsior-Bachelor%E2%80%99s-LA','Excelsior is my second choice; TESU wins this one...'),
  (D+'Computer-Science-in-EU','Does the TESU BACS finally have a viable challenger?')]),
])

# ---- batch 2 ----
L=R+'LibertyUniversity/comments/'
school('liberty',[
 (L+'fohv5c/lus_administration_reputation_effect_anyone_in/','LUs administration reputation effect anyone in job search?','2020-03-25'),
 (L+'enwje8/employers_perception_of_lu_and_luo/','Employer\'s Perception of LU and LUO','2020-01-13'),
 (L+'yrrvx4/what_is_your_opinion_of_liberty/','What is Your Opinion of Liberty?','2022-11-11'),
 (L+'1663wcp/lu_reputation/','LU Reputation','2023-08-31'),
 (L+'i483cc/students_and_grads_how_has_a_liberty_degree/','Students and Grads: How has a Liberty Degree treated you in the real word?','2020-08-05'),
],[
 ('Many say experience matters more than the school name','mixed','Graduates in several threads say employers mostly look for the degree and experience, and that most employers do not know or care much where it came from.',[
  (L+'fohv5c/lus_administration_reputation_effect_anyone_in/','At the end of the day, your work performance and experience eventually trumps your education in my opinion.'),
  (L+'i483cc/students_and_grads_how_has_a_liberty_degree/','It has not been limiting in any way. Most employers really value experience anyway.'),
  (L+'1663wcp/lu_reputation/','An accredited degree is just that: an accredited degree.')]),
 ('Some report the school name has been a barrier','concern','Other graduates say the school name has come up in interviews or affected a job search, mostly depending on the region or field, and that grad school or academia may be harder.',[
  (L+'i483cc/students_and_grads_how_has_a_liberty_degree/','I put it far down on my resume. It has come up in job interviews especially when the company is located in Virginia.'),
  (L+'yrrvx4/what_is_your_opinion_of_liberty/','I heavily suspect it\'s because of the stigma that comes with going here.'),
  (L+'enwje8/employers_perception_of_lu_and_luo/','It will absolutely be a disadvantage if you’re going into academia or want to do a grad program')]),
])

S=R+'SNHU/comments/'
school('snhu',[
 (S+'n98nud/is_online_snhu_worth_it_officially_an_alumni/','Is online SNHU worth it? (Officially an Alumni)','2021-05-10'),
 (S+'1b5pb64/accounting_graduates_was_it_worth_it/','Accounting graduates. Was it worth it?','2024-03-03'),
 (S+'1cb83ge/jobs_after_school/','Jobs after school','2024-04-23'),
 (S+'1fvnt4d/for_those_doubting_the_validity_of_a_snhu_degree/','For those doubting the validity of a SNHU degree',''),
],[
 ('Graduates report jobs and say the degree was accepted','praise','Graduates describe finding jobs after the degree and say employers treated it as a normal bachelor’s.',[
  (S+'1b5pb64/accounting_graduates_was_it_worth_it/','SNHU prepared me to do my job well.'),
  (S+'1cb83ge/jobs_after_school/','I got a full time remote job on a software development team based on my GPA at SNHU.'),
  (S+'1fvnt4d/for_those_doubting_the_validity_of_a_snhu_degree/','They did ask me if I had a bachelor’s degree, but did not once ask where it came from.')]),
 ('Flexible, but a lot of work','mixed','Students describe a flexible schedule with two classes at a time, and also a heavy weekly workload for people with jobs and families.',[
  (S+'n98nud/is_online_snhu_worth_it_officially_an_alumni/','As long as you set time aside, whether it\'s a couple of hours every day or just all day Saturday or Sunday, you can make it work.'),
  (S+'1fvnt4d/for_those_doubting_the_validity_of_a_snhu_degree/','It felt like absolute hell at times while I was going through it- as a full-time IT worker solo parenting my two young kids.')]),
 ('Results depend on field experience','mixed','Students say the degree helped most when paired with work in the field, and one student without field experience could not get interviews.',[
  (S+'1b5pb64/accounting_graduates_was_it_worth_it/','I think this program would be more beneficial to people already working in a related job role or already working in the industry'),
  (S+'1fvnt4d/for_those_doubting_the_validity_of_a_snhu_degree/','I already had a job working in tech, but my boss pulled me aside one day and told me not having a bachelor’s degree could limit the type of projects available to me despite my skill sets.')]),
])

U=R+'UoPeople/comments/'
school('ipeds-488846',[
 (U+'1jzsj1o/is_university_of_the_people_a_good_choice_looking/','Is University of the People a good choice? Looking for honest feedback','2025-04-15'),
 (U+'1khvlhp/is_university_of_the_people_legit_and_worth_it/','Is University of the People legit and worth it? (want to start next term)','2025-05-08'),
 (U+'1cmv4a3/overall_experience_with_uopeople_mba/','Overall experience with UoPeople MBA','2024-05-08'),
],[
 ('Valued for very low cost','praise','Students call it worthwhile for the cost and say the per-course assessment fee is small compared with other colleges.',[
  (U+'1jzsj1o/is_university_of_the_people_a_good_choice_looking/','It is tuition free, but you will pay a $140 assessment fee per course at the end of each.'),
  (U+'1khvlhp/is_university_of_the_people_legit_and_worth_it/','I\'m taking two classes and it\'s very manageable for me personally.'),
  (U+'1cmv4a3/overall_experience_with_uopeople_mba/','Overall for the cost I love it.')]),
 ('Mostly self-directed, with limited instructor support','concern','Several students say the program is largely self-study with little instructor contact, including one master’s student.',[
  (U+'1jzsj1o/is_university_of_the_people_a_good_choice_looking/','The support from instructors is minimal at best, if not non-existent.'),
  (U+'1cmv4a3/overall_experience_with_uopeople_mba/','I see it as an alternative to self-study, one that provides structure and due dates.')]),
 ('Weekly deadlines and writing do not suit everyone','mixed','Students mention weekly deadlines and regular writing, which suited some and not others.',[
  (U+'1jzsj1o/is_university_of_the_people_a_good_choice_looking/','They have hard deadlines every week, they don\'t accept late work'),
  (U+'1khvlhp/is_university_of_the_people_legit_and_worth_it/','Especially with all the writing you have to turn in every week.')]),
])

M=R+'UMGC/comments/'
school('umgc',[
 (M+'13av02s/is_it_difficult_to_find_employment_after/','Is it difficult to find employment after graduating from UMGC, especially considering how it is an online school?','2023-05-08'),
 (M+'ol4iqw/umgc_review/','UMGC Review','2021-07-15'),
 (M+'lljjlp/is_umgc_worth_it/','Is UMGC worth it?','2021-02-17'),
 (R+'cscareerquestions/comments/clkxbr/umuc_umgcs_reputation_in_cs/','UMUC / UMGC\'s reputation in CS','2019-08-03'),
 (M+'1moj91b/honest_question/','Honest Question','2025-08-12'),
],[
 ('Graduates say experience matters more than the school name','mixed','Alumni who found jobs credit internships and work experience, and several say employers mostly need to see the degree.',[
  (M+'13av02s/is_it_difficult_to_find_employment_after/','It\'s your experiences that makes up most of your resume.'),
  (M+'ol4iqw/umgc_review/','I had about 2 internships experience using my UMGC degree on my resume before I graduated so those experiences helped me out.'),
  (M+'1moj91b/honest_question/','I think a lot of people overestimate how much it matters where the degree comes from for most jobs.')]),
 ('Seen as a fit for government and military-to-civilian careers','praise','Commenters say many people in government and contractor jobs hold UMGC degrees, and that it clears the degree requirement.',[
  (M+'1moj91b/honest_question/','The school has secured its spot in the military to civilian pipeline.'),
  (M+'lljjlp/is_umgc_worth_it/','Will it check that diploma box to get you to the interview? You betcha.')]),
 ('Some say employers view online or less selective schools differently','concern','A few commenters say some employers see online degrees or UMGC as less competitive than other Maryland schools, while noting the online format is often not visible on a resume.',[
  (M+'ol4iqw/umgc_review/','Of course, UMD is a more reputable school in a lot of employers eyes but it really depends on what you do with your degree and your past experiences.'),
  (R+'cscareerquestions/comments/clkxbr/umuc_umgcs_reputation_in_cs/','So I would say there is a bit of discrimination against online degrees as they are looked as less than degrees from brick and mortar schools')]),
 ('Career support experiences differ','mixed','One graduate called career, alumni and mentorship services weak; another found advisors helpful with resume feedback.',[
  (M+'13av02s/is_it_difficult_to_find_employment_after/','Alumni Services, Career Services, and the Mentorship programs are all pretty weak.'),
  (M+'ol4iqw/umgc_review/','the advisors were really helpful with my resume feedback and career search.')]),
])
