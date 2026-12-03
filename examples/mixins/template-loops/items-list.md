---
title: Purchase Order
client_name: ACME Corp
currency: USD
tax_rate: 0.21
items:
  - name: Laptop
    quantity: 2
    price: 999
    rush: true
  - name: Monitor
    quantity: 4
    price: 249
    rush: false
  - name: Mouse
    quantity: 10
    price: 29
    rush: false
parties:
  - role: Buyer
    name: ACME Corp
  - role: Seller
    name: Tech Solutions Inc
deliveries:
  north: 2026-03-10
  south: 2026-03-24
---

# {{title}} for {{client_name}}

l. Items

| Item | Quantity | Unit price | Total |
| --- | --- | --- | --- |
{{#each items}}
| {{name}}{{#if rush}} (rush){{/if}} | {{quantity}} | {{formatCurrency price ../currency}} | {{formatCurrency (multiply quantity price) ../currency}} |
{{/each}}

The order has {{length items}} lines. Tax: {{formatPercent tax_rate 0}}.

l. Parties

{{#each parties}}
{{add @index 1}}. {{role}}: **{{name}}**{{#if @last}}.{{else}};{{/if}}
{{/each}}

l. Deliveries

Each key of an object is available as `@key`:

{{#each deliveries}}
- {{@key}}: {{formatDate this "MMMM D, YYYY"}}
{{/each}}

l. Items in a sentence

The Seller will deliver {{#each items}}{{quantity}} x {{name}}{{#unless @last}}, {{/unless}}{{/each}} to the Buyer.
