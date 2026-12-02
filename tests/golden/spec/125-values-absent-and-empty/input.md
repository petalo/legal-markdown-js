---
name: Acme
price: 5
zero: 0
off: false
empty: ''
nothing: null
redacted: '[REDACTED]'
due: 2025-03-01
parties:
  - name: Ana
    due: 2025-04-02
  - name: ''
  - name: null
  - city: Lima
---

Root: {{name}} {{zero}} {{off}} ({{empty}}) {{nothing}} {{missing}} {{redacted}}

Helpers: {{upper name}} {{upper zero}} ({{upper empty}}) {{upper nothing}} {{upper missing}} {{upper redacted}}

Amounts: {{multiply price zero}} {{multiply price quantity}} {{formatEuro (multiply price quantity)}} ({{multiply price empty}})

Dates: {{due}} {{formatDate due "US"}} {{formatDate missing "US"}} {{addYears due missing}} ({{formatDate empty}})

{{#each parties}}
- {{name}}, {{upper name}}, {{this.name}}, {{due}}, of {{../name}}
{{/each}}

[site]({{missing}}) and `{{missing}}`

| Field       | Value     |
| ----------- | --------- |
| {{missing}} | {{empty}} |
