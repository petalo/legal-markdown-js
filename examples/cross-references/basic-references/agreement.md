---
title: 'Internal Cross-References Example'
level-one: 'Article %n.'
level-two: 'Section %n.'
level-three: '(%n)'
---

# {{title}}

This document demonstrates internal cross-referencing capabilities following the
original Ruby Legal Markdown specification.

l. |definitions| **Definitions**

For purposes of this Agreement, the following terms have the meanings set forth
below. Capitalized terms not defined herein shall have the meanings assigned in
|payment|.

l. |scope| **Scope of Work**

The services described herein are subject to the payment terms outlined in
|payment| and the termination provisions of |termination|.

ll. |specifications| **Service Specifications**

All services must comply with the standards referenced in |specifications|.

ll. |delivery| **Delivery Requirements**

Delivery schedules are subject to the force majeure provisions detailed in
|misc|.

l. |payment| **Payment Terms**

Payment obligations as defined in |payment| are binding upon both parties.

ll. |invoicing| **Invoice Processing**

Invoices shall be submitted according to the procedures outlined in |invoicing|.

ll. |late_fees| **Late Payment**

Late payment penalties are governed by |late_fees| and |governing|.

l. |termination| **Termination**

ll. |term_cause| **Termination for Cause**

Either party may terminate this Agreement for cause as defined in |term_cause|.

ll. |term_convenience| **Termination for Convenience**

Termination for convenience requires notice as specified in |term_convenience|.

lll. |term_effect| **Effect of Termination**

Upon termination, the provisions of |term_effect| shall remain in effect.

l. |disputes| **Dispute Resolution**

ll. |governing| **Governing Law**

This Agreement is subject to |governing|.

ll. |arbitration| **Arbitration**

Disputes shall be resolved through arbitration as detailed in |arbitration|.

l. |misc| **Miscellaneous**

ll. |amendments| **Amendment**

This Agreement may only be amended as provided in |amendments|.

ll. |entire| **Entire Agreement**

This Agreement, together with the documents referenced in |entire|, constitutes
the entire agreement.

---

## Cross-Reference Notes

This document demonstrates how internal cross-references work:

- `` `|definitions|` `` → References Article 1. (Definitions)
- `` `|scope|` `` → References Article 2. (Scope of Work)
- `` `|payment|` `` → References Article 3. (Payment Terms)
- `` `|termination|` `` → References Article 4. (Termination)
- `` `|disputes|` `` → References Article 5. (Dispute Resolution)
- `` `|misc|` `` → References Article 6. (Miscellaneous)
- `` `|specifications|` `` → References Section 1. (Service Specifications)
- `` `|delivery|` `` → References Section 2. (Delivery Requirements)
- `` `|invoicing|` `` → References Section 1. (Invoice Processing)
- `` `|late_fees|` `` → References Section 2. (Late Payment)
- And many more...

## Usage

Process this file to see how internal cross-references are resolved:

```bash
legal-md agreement.md agreement-output.md
```

The processor will:

1. Scan for headers whose title starts with `|key|`
2. Assign section numbers based on legal numbering (l., ll., lll.)
3. Replace all `|key|` references with what their header prints
4. Remove the key from the title of its header
