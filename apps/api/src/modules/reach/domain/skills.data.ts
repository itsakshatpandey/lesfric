// Ported from planning/reach-reference/skills.mjs. The expressions are unchanged.

/** Bump when the list changes, so stored jobs are read again. */
export const SKILLS_VERSION = 1;

export interface Skill {
  name: string;
  area: string;
  /** The skill it builds on. */
  after: string | null;
  /** Skills that can stand in for each other. */
  family: string | null;
  rx: RegExp;
}

type Row = [string, string, string | null, string | null, RegExp];

// prettier-ignore
const ROWS: Row[] = [
['Java','Languages',null,'language',/\bJava\b(?!\s?Script)/],
['Python','Languages',null,'language',/\bpython\b/i],
['Go','Languages',null,'language',/\bGolang\b|(?<!\bto )\bGo\b(?=\s*(?:,|\/|\)|;|\.(?:\s|$)|or\b|and\b|programming\b|language\b|$))(?!\.? ?to)/m],
['C++','Languages',null,'language',/\bC\+\+/i],
['C','Languages',null,'language',/(?<![\w+#.&'’-])C(?=\s*(?:,|\/|\)| or | and |programming))(?![+#])/],
['C#/.NET','Languages',null,'language',/\bC#|\.NET\b/],
['Rust','Languages',null,'language',/\bRust\b/],
['Kotlin','Languages','Java','language',/\bkotlin\b/i],
['Scala','Languages','Java','language',/\bScala\b/],
['Ruby','Languages',null,'language',/\bRuby\b/],
['JavaScript','Languages',null,'language',/\bjavascript\b/i],
['TypeScript','Languages','JavaScript','language',/\btypescript\b/i],
['Shell scripting','Languages',null,null,/\bbash\b|\bshell script/i],
['REST APIs','Backend',null,null,/\brest(?:ful)?\s?(?:api|service|web service)s?\b|\bRESTful\b/i],
['Spring Boot','Backend','Java','backend framework',/\bspring\s?boot\b|\bspring\b(?=\s*(?:,|\/|\)|framework|cloud|mvc|and\b))/i],
['Node.js','Backend','JavaScript','backend framework',/\bnode\.?js\b/i],
['Django, Flask or FastAPI','Backend','Python','backend framework',/\bdjango\b|\bflask\b|\bfastapi\b/i],
['GraphQL','Backend','REST APIs',null,/\bgraphql\b/i],
['gRPC','Backend','REST APIs',null,/\bgrpc\b/i],
['Microservices','Backend','REST APIs',null,/\bmicro-?services?\b/i],
['HTML and CSS','Frontend',null,null,/\bhtml5?\b|\bcss3?\b/i],
['React','Frontend','JavaScript','frontend framework',/\bReact(?:\.?\s?js)?\b(?!\s+(?:to|quickly|Native))/],
['Next.js','Frontend','React','frontend framework',/\bnext\.js\b/i],
['Angular','Frontend','TypeScript','frontend framework',/\bangular(?:\.?js)?\b/i],
['Vue','Frontend','JavaScript','frontend framework',/\bvue(?:\.?js)?\b/i],
['React Native, Android or iOS','Frontend',null,null,/\breact native\b|\bandroid\b|\biOS\b|\bswiftui?\b/i],
['SQL','Data',null,null,/\bsql\b/i],
['PostgreSQL','Data','SQL','database',/\bpostgres(?:ql)?\b/i],
['MySQL','Data','SQL','database',/\bmysql\b/i],
['MongoDB','Data',null,'database',/\bmongo(?:db)?\b/i],
['DynamoDB or Cassandra','Data',null,'database',/\bdynamodb\b|\bcassandra\b/i],
['Redis','Data',null,null,/\bredis\b/i],
['Kafka','Data',null,'messaging',/\bkafka\b/i],
['RabbitMQ or SQS','Data',null,'messaging',/\brabbitmq\b|\bSQS\b/i],
['Elasticsearch','Data',null,null,/\belastic\s?search\b|\bopensearch\b/i],
['Spark','Data',null,'big data',/\bspark\b(?!\s+(?:joy|curiosity|innovation|change|new|ideas))/i],
['Airflow','Data',null,null,/\bairflow\b/i],
['Linux','Cloud and infrastructure',null,null,/\blinux\b|\bunix\b/i],
['Docker','Cloud and infrastructure','Linux',null,/\bdocker\b|\bcontaineri[sz]/i],
['Kubernetes','Cloud and infrastructure','Docker',null,/\bkubernetes\b|\bk8s\b/i],
['CI/CD','Cloud and infrastructure',null,null,/\bci\s?(?:\/|and|&)\s?cd\b|\bjenkins\b|\bgithub actions\b/i],
['Terraform','Cloud and infrastructure',null,null,/\bterraform\b/i],
['AWS','Cloud and infrastructure',null,'cloud',/\bAWS\b|\bAmazon Web Services\b/],
['Google Cloud','Cloud and infrastructure',null,'cloud',/\bGCP\b|\bGoogle Cloud\b/],
['Azure','Cloud and infrastructure',null,'cloud',/\bazure\b/i],
['Monitoring','Cloud and infrastructure',null,null,/\bprometheus\b|\bgrafana\b|\bobservability\b|\bopentelemetry\b|\bdatadog\b/i],
['Machine learning','AI',null,null,/\bmachine learning\b|\bML (?:model|system|algorithm|pipeline)s?\b/i],
['PyTorch or TensorFlow','AI','Machine learning','ml framework',/\bpytorch\b|\btensorflow\b/i],
['LLMs','AI',null,null,/\bLLMs?\b|\blarge language models?\b/i],
['RAG','AI','LLMs',null,/\bRAG\b|\bretrieval[- ]augmented\b/],
['AI agents','AI','LLMs',null,/\bagentic\b|\bAI agents?\b|\bMCP\b/i],
['Data structures and algorithms','Fundamentals',null,null,/\bdata structures\b|\balgorithms?\b/i],
['Object-oriented design','Fundamentals',null,null,/\bobject[- ]oriented\b|\bOOPS?\b|\bdesign patterns\b/i],
['System design','Fundamentals',null,null,/\bsystems? design\b|\bsystem architecture\b/i],
['Distributed systems','Fundamentals','System design',null,/\bdistributed (?:systems?|computing)\b/i],
['Operating systems','Fundamentals',null,null,/\boperating systems?\b/i],
['Multithreading','Fundamentals','Operating systems',null,/\bmulti-?thread|\bconcurren(?:cy|t)\b(?!ly)/i],
['Networking','Fundamentals',null,null,/\bTCP(?:\/IP)?\b|\bcomputer networks?\b|\bnetworking (?:concepts|fundamentals|protocols|knowledge)\b/i],
['Automated testing','Fundamentals',null,null,/\bunit[- ]test|\bintegration test|\btest[- ]driven\b|\bautomated test|\btest automation\b/i],
['Git','Fundamentals',null,null,/\bgit\b(?!hub)/i],
];

export const SKILLS: readonly Skill[] = ROWS.map(([name, area, after, family, rx]) => ({
  name,
  area,
  after,
  family,
  rx,
}));
