---
title: Service Agreement
client:
  name: Acme Corporation
  address: 123 Business St, City, State 12345
  contact: john@acme.com
vendor:
  name: Tech Solutions Inc
  address: 456 Tech Ave, City, State 67890
  contact: sales@techsolutions.example
service_type: Software Development
payment_terms:
  amount: 50000
  currency: USD
  schedule: monthly
  late_fee: true
start_date: '@today'
duration_months: 12
level-one: 'Article %n.'
level-two: 'Section %l1.%l2'
---

# {{title}}

This agreement is entered into on {{start_date}} between:

**CLIENT**: {{client.name}}  
Address: {{client.address}}  
Contact: {{client.contact}}

**VENDOR**: {{vendor.name}}  
Address: {{vendor.address}}  
Contact: {{vendor.contact}}

l. **Services**

ll. The Vendor agrees to provide {{service_type}} services to the Client.

l. **Payment Terms**

ll. The Client shall pay {{payment_terms.amount}} {{payment_terms.currency}}, paid {{payment_terms.schedule}}.

ll. [Any payment not received within 30 days of the due date incurs a late fee of 1.5% per month on the overdue amount.]{payment_terms.late_fee}

l. **Duration**

ll. This agreement commences on {{start_date}} and continues for {{duration_months}} months.
