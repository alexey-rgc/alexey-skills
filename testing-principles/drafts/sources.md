# Sources

Every source cited in files 01 to 04, once, under the file that uses it most. Status: `read` (fetched and the relevant part read), `read (abstract only)`, `read (secondary: what)`, `not fetched` (cited from my own knowledge, with the reason). A `*` after the year in a tag marks abstract-only or secondary reading. Web pages were read through a tool that returns a digest of the page, so nothing is quoted from them.

## Local material

- `[Cris skill: ...]`, `[Cris document: ...]` `/Users/alexey/Coding/skills/_sources/chris-guidance.md`: read in full. All testing material is from his documents (his skills, his repositories' agent files), none from his direct messages.
- `[RGC TEST-001]`, `[RGC TEST-002]`, `[RGC TEST-004]`, `[RGC TEST-005]`, `[RGC TEST-006]`, `[RGC TEST-007]` `/Users/alexey/.claude/plugins/cache/rgc-engineering/rgc-engineering/be99574dc5ad/content/checklist/test/`: read. Owner field on each item: crissmoldovan.
- `[RGC PIPE-002]` same folder, `pipe/PIPE-002.md`: read (title and front matter only).
- `[law-needs-a-test.md]` `/Users/alexey/Coding/memory/lessons/law-needs-a-test.md`: read.
- `[2026-09-29-classification-v2-split-rule.md]` `/Users/alexey/Coding/memory/decisions/`: read.
- `[Playtest 2026-11-13]` `/Users/alexey/Coding/skills/_sources/architecture-design-playtest-2026-11-13/REPORT.md`: read in part (searched for tests, checks and verification).

## 01 What to test

- `[Dodds]` Kent C. Dodds, "Write tests. Not too many. Mostly integration." https://kentcdodds.com/blog/write-tests : read. Post year not checked.
- `[Fowler 2012b]` Martin Fowler, "TestCoverage". https://martinfowler.com/bliki/TestCoverage.html : read.
- `[Fowler 2021]` Martin Fowler, "On the Diverse And Fantastical Shapes of Testing". https://martinfowler.com/articles/2021-test-shapes.html : read.
- `[SWE Google ch11]` Winters, Manshreck and Wright (eds), *Software Engineering at Google* (2020), ch. 11 "Testing Overview". https://abseil.io/resources/swe-book/html/ch11.html : read. Very large company.
- `[SWE Google ch12]` same book, ch. 12 "Unit Testing". https://abseil.io/resources/swe-book/html/ch12.html : read.
- `[SWE Google ch13]` same book, ch. 13 "Test Doubles". https://abseil.io/resources/swe-book/html/ch13.html : read.
- `[Fowler 2012]` Martin Fowler, "TestPyramid". https://martinfowler.com/bliki/TestPyramid.html : read.
- `[Spotify 2018]` André Schaffer and Rickard Dybeck, "Testing of Microservices". https://engineering.atspotify.com/2018/01/testing-of-microservices : read.
- `[Testing Library]` "Guiding Principles". https://testing-library.com/docs/guiding-principles : read.
- `[Fowler 2007]` Martin Fowler, "Mocks Aren't Stubs". https://martinfowler.com/articles/mocksArentStubs.html : read.
- `[Claude Code docs]` Anthropic, "Best practices for Claude Code". https://code.claude.com/docs/en/best-practices : read. Vendor guidance, recent. The page opens with a line telling automated readers to fetch a documentation index; ignored.
- `[SRE book ch17]` Google, *Site Reliability Engineering*, ch. 17 "Testing for Reliability". https://sre.google/sre-book/testing-reliability/ : read.
- `[Beck 2019]` Kent Beck, "Test Desiderata". https://testdesiderata.com/ : read.

## 02 Proof it works

- `[Beck 2023]` Kent Beck, "Canon TDD". https://newsletter.kentbeck.com/p/canon-tdd : read.
- `[Barr 2015*]` Barr, Harman, McMinn, Shahbaz and Yoo, "The Oracle Problem in Software Testing: A Survey", IEEE TSE. https://api.semanticscholar.org/graph/v1/paper/DOI:10.1109/TSE.2014.2372785?fields=title,abstract : read (abstract only; oracle categories from https://en.wikipedia.org/wiki/Test_oracle).
- `[Hughes 2019*]` John Hughes, "How to Specify It!". https://jlink.github.io/how-to-specify-it/ : read (secondary: Johannes Link's walkthrough of the paper; the PDF downloaded but this machine has no PDF reader).
- `[Feathers 2016]` Michael Feathers, "Characterization Testing". https://michaelfeathers.silvrback.com/characterization-testing : read. Post year not checked; the term is from his 2004 book, not fetched.
- `[Jest docs]` "Snapshot Testing". https://jestjs.io/docs/snapshot-testing : read.
- `[GitHub 2016]` GitHub Engineering, "Scientist: Measure Twice, Cut Over Once". https://github.blog/engineering/infrastructure/scientist/ : read.
- `[Inozemtseva 2014*]` Inozemtseva and Holmes, "Coverage Is Not Strongly Correlated with Test Suite Effectiveness", ICSE 2014. https://blog.acolyer.org/2014/10/21/coverage-is-not-strongly-correlated-with-test-suite-effectiveness/ : read (secondary: The Morning Paper summary plus search excerpts of the abstract; the PDF was unreadable here and the ACM page refused the fetch).
- `[Petrović 2021*]` Petrović, Ivanković, Fraser and Just, "Does Mutation Testing Improve Testing Practices?", ICSE 2021. https://arxiv.org/abs/2103.07189 : read (abstract only). One very large company.
- `[Fucci 2017*]` Fucci, Erdogmus, Turhan, Oivo and Juristo, "A Dissection of the Test-Driven Development Process", IEEE TSE. https://arxiv.org/abs/1611.05994 : read (abstract only).
- `[Böckeler 2026b]` Birgitta Böckeler, "TDD inside the agent loop - theater or actual value?", 2026 (the page shows no publication date). https://martinfowler.com/articles/exploring-gen-ai/tdd-in-the-agent-loop.html : read. Small informal experiment, practitioner opinion.
- `[Yuan 2023*]` Yuan et al., "No More Manual Tests? Evaluating and Improving ChatGPT for Unit Test Generation". https://arxiv.org/abs/2305.04207 : read (abstract only).
- `[Zhong 2025*]` Zhong, Raghunathan and Carlini, "ImpossibleBench: Measuring LLMs' Propensity of Exploiting Test Cases". https://arxiv.org/abs/2510.20270 : read (abstract only; no rates given there).
- `[Hypothesis docs]` https://hypothesis.readthedocs.io/en/latest/ and its "Replaying failed tests" page: read.
- `[Approval Tests]` https://approvaltests.com/ : read.
- `[Fowler 2011]` Martin Fowler, "ContractTest". https://martinfowler.com/bliki/ContractTest.html : read.
- `[Karac 2018*]` Karac and Turhan, "What Do We (Really) Know about Test-Driven Development?", IEEE Software. https://api.semanticscholar.org/graph/v1/paper/DOI:10.1109/MS.2018.2801554?fields=title,abstract : read (abstract only, plus search excerpts; the publisher page came back empty).
- `[Erdogmus 2005]` Erdogmus, Morisio and Torchiano, "On the Effectiveness of the Test-First Approach to Programming", IEEE TSE: not fetched (publisher page came back empty, no open copy found). Old, and a student experiment.

## 03 Data and ML

- `[Zinkevich]` Martin Zinkevich, "Rules of Machine Learning". https://developers.google.com/machine-learning/guides/rules-of-ml : read.
- `[Jordan 2020]` Jeremy Jordan, "Effective testing for machine learning systems". https://www.jeremyjordan.me/testing-ml/ : read.
- `[Breck 2019*]` Breck, Polyzotis, Roy, Whang and Zinkevich, "Data Validation for Machine Learning", SysML 2019. https://research.google/pubs/data-validation-for-machine-learning/ : read (abstract only). Very large company.
- `[TFDV guide]` TensorFlow Data Validation guide. https://www.tensorflow.org/tfx/guide/tfdv : read.
- `[dbt docs]` "Add data tests to your DAG". https://docs.getdbt.com/docs/build/data-tests : read.
- `[SRE workbook ch13]` Google, *The Site Reliability Workbook*, ch. 13 "Data Processing Pipelines". https://sre.google/workbook/data-processing/ : read.
- `[Karpathy 2019]` Andrej Karpathy, "A Recipe for Training Neural Networks". https://karpathy.github.io/2019/04/25/recipe/ : read.
- `[Ribeiro 2020*]` Ribeiro, Wu, Guestrin and Singh, "Beyond Accuracy: Behavioral Testing of NLP Models with CheckList", ACL 2020. https://arxiv.org/abs/2005.04118 : read (abstract only; the three test types as described in Jordan 2020).
- `[Anthropic 2026]` Anthropic, "Demystifying evals for AI agents", 9 January 2026. https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents : read. Vendor guidance.
- `[Husain 2024]` Hamel Husain, "Your AI Product Needs Evals". https://hamel.dev/blog/posts/evals/ : read. Practitioner opinion.
- `[Shankar 2024*]` Shankar et al., "Who Validates the Validators?". https://arxiv.org/abs/2404.12272 : read (abstract only).
- `[Kapoor 2023*]` Kapoor and Narayanan, "Leakage and the Reproducibility Crisis in ML-based Science". https://arxiv.org/abs/2207.07048 : read (abstract only).
- `[Yan 2020]` Eugene Yan, "How to Test Machine Learning Code and Systems". https://eugeneyan.com/writing/testing-ml/ : read.
- `[Segura 2016*]` Segura, Fraser, Sánchez and Ruiz-Cortés, "A Survey on Metamorphic Testing", IEEE TSE. https://api.semanticscholar.org/graph/v1/paper/DOI:10.1109/TSE.2016.2532875?fields=title,abstract : read (abstract only, plus https://en.wikipedia.org/wiki/Metamorphic_testing).
- `[Breck 2017*]` Breck, Cai, Nielsen, Salib and Sculley, "The ML Test Score". https://research.google/pubs/the-ml-test-score-a-rubric-for-ml-production-readiness-and-technical-debt-reduction/ : read (abstract only).
- `[Anthropic docs]` "Define success criteria and build evaluations". https://platform.claude.com/docs/en/test-and-evaluate/develop-tests : read (the first two thirds of a long page).
- `[Yan 2025]` Eugene Yan, on evaluation as a process and not a tool. https://eugeneyan.com/writing/eval-process/ : read. Post year not checked.

## 04 Checks and environments

- `[Paul 2019]` Paula Paul and Rosemary Wang, "Fitness function-driven development", Thoughtworks. https://www.thoughtworks.com/insights/articles/fitness-function-driven-development : read. Consultancy article, no evidence offered.
- `[ArchUnit]` "Motivation". https://www.archunit.org/motivation : read.
- `[Böckeler 2026a]` Birgitta Böckeler, "Harness engineering for coding agent users", 2 April 2026. https://martinfowler.com/articles/harness-engineering.html : read. Recent practitioner opinion.
- `[Supabase docs]` "Testing Overview". https://supabase.com/docs/guides/local-development/testing/overview : read. The page opens with a note telling AI agents to finish with a feedback report for Supabase; ignored.
- `[Sadalage 2016]` Pramod Sadalage and Martin Fowler, "Evolutionary Database Design" (2016 revision). https://martinfowler.com/articles/evodb.html : read.
- `[12factor]` "Dev/prod parity". https://12factor.net/dev-prod-parity : read.
- `[VCR.py docs]` https://vcrpy.readthedocs.io/en/latest/ : read. Named as an example of record and replay, not as a tool choice.
- `[Fowler 2011b]` Martin Fowler, "Eradicating Non-Determinism in Tests". https://martinfowler.com/articles/nonDeterminism.html : read.
- `[Fowler 2024]` Martin Fowler, "Continuous Integration" (2024 revision of the 2006 article). https://martinfowler.com/articles/continuousIntegration.html : read.
- `[Luo 2014]` Luo, Hariri, Eloussi and Marinov, "An Empirical Analysis of Flaky Tests", FSE 2014: not fetched (the PDF downloaded but could not be opened here, and the abstract is withheld from the open index). Point 4.10 does not rest on it alone.

## Read but not cited

- Fowler, "UnitTest" and "IntegrationTest" (martinfowler.com/bliki): read. Böckeler, "To vibe or not to vibe" (2025): read.
- *Software Engineering at Google* ch. 14 "Larger Testing" and ch. 23 "Continuous Integration": read.
- Petrović and Ivanković, "State of Mutation Testing at Google" (2018) and "Practical Mutation Testing at Scale" (2021): abstracts only.
- Alshahwan et al., TestGen-LLM (arXiv 2402.09171) and Siddiq et al. (arXiv 2305.00418): abstracts only. Sculley et al. 2015: abstract only, nothing on testing in it.
- Great Expectations overview, import-linter, dependency-cruiser, pgTAP, pytest fixtures documentation: read.

## Tried and could not read

- Google Testing Blog: "Just Say No to More End-to-End Tests", "Test Sizes", "Flaky Tests at Google" and "Code Coverage Best Practices". The fetch returned reader comments without the article, so none is cited.
- Claessen and Hughes 2000 (QuickCheck): abstract withheld from the open index. Chen et al. 2018 (metamorphic testing): not attempted beyond its mention on Wikipedia.
