---
title: 'Internal Cross-References Example'
client_name: 'ACME Corporation'
service_provider: 'Tech Solutions Inc'
contract_value: 50000
effective_date: '2024-01-01'
level-one: 'Article %n.'
level-two: 'Section %n.'
level-three: '(%n)'
---

# {{title}}

This document demonstrates internal cross-references using pipe syntax.

l. |parties| **Contract Parties**

The client is {{client_name}} and the service provider is {{service_provider}}.
As defined in |parties|, both entities agree to the terms outlined below.

l. |financial| **Financial Terms**

The contract value is {{contract_value}} effective {{effective_date}}. Financial
obligations are detailed in |financial| and referenced throughout.

l. |details| **Contract Details**

This agreement is effective from {{effective_date}} between the parties defined
in |parties|:

ll. |primary| **Primary Obligations**

Primary obligations as outlined in |primary| include delivery and payment terms.

ll. |secondary| **Secondary Obligations**

Secondary obligations per |secondary| include maintenance and support.

l. |disputes| **Dispute Resolution**

Any disputes arising from |financial| or |details| shall be resolved according
to |disputes|.

l. |summary| **Summary**

Contract between parties per |parties| with financial terms in |financial| and
details in |details|. Disputes handled according to |disputes| as summarized in
|summary|.
