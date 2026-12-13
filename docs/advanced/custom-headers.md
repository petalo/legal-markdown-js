# Custom Header Formats

Recipes for the numbering of the headers. The tokens (`%n`, `%l1`, `%R`...) and the rules are in
[Headers and numbering](../features/headers-numbering.md); this page only shows formats that you can
copy into the frontmatter. Each one is applied to the same document:

```markdown
l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

Every example on this page is run by the docs test (`tests/unit/docs/docs-outputs.test.ts`). A level
you do not give a format prints as `%n.`.

## Contract: articles and sections

```markdown
---
level-1: "Article %n."
level-2: "Section %n."
level-3: "(%n)"
level-4: "(%n%a)"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# Article 1. Definitions

##   Section 1. Terms

###     (1) Affiliate

####       (1a) Control

# Article 2. Services

##   Section 1. Scope
```

## Academic: dotted numbers

```markdown
---
level-1: "%l1."
level-2: "%l1.%l2"
level-3: "%l1.%l2.%l3"
level-4: "%l1.%l2.%l3.%l4"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# 1. Definitions

##   1.1 Terms

###     1.1.1 Affiliate

####       1.1.1.1 Control

# 2. Services

##   2.1 Scope
```

## Roman numerals and letters

```markdown
---
level-1: "%R."
level-2: "%A."
level-3: "%n)"
level-4: "(%a)"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# I. Definitions

##   A. Terms

###     1) Affiliate

####       (a) Control

# II. Services

##   A. Scope
```

## Leading zeros

```markdown
---
level-1: "%02n."
level-2: "%02l1.%02l2"
level-3: "%02l1.%02l2.%02l3"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# 01. Definitions

##   01.01 Terms

###     01.01.01 Affiliate

####       1. Control

# 02. Services

##   02.01 Scope
```

## Spanish

```markdown
---
level-1: "Artículo %n."
level-2: "%n.º"
level-3: "%a)"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# Artículo 1. Definitions

##   1.º Terms

###     a) Affiliate

####       1. Control

# Artículo 2. Services

##   1.º Scope
```

## French

```markdown
---
level-1: "Article %n :"
level-2: "%n°"
level-3: "%a)"
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# Article 1 : Definitions

##   1° Terms

###     a) Affiliate

####       1. Control

# Article 2 : Services

##   1° Scope
```

## German

```markdown
---
level-1: "§ %n"
level-2: "(%n)"
level-3: "%a."
---

l. Definitions

ll. Terms

lll. Affiliate

llll. Control

l. Services

ll. Scope
```

```text
# § 1 Definitions

##   (1) Terms

###     a. Affiliate

####       1. Control

# § 2 Services

##   (1) Scope
```

## Tips

- Quote the format in YAML: `level-1: "%R."`.
- The format is text. Put the words you need (`Article`, `Section`, `§`) around the tokens.
- To see the formats that the document already has, or start a new document, run
  `legal-md --headers contract.md`.
- A format applies to the whole document. There is no conditional or inherited format, and a
  format given by an imported file is ignored: the header formats are the document's own.

## See also

- [Headers and numbering](../features/headers-numbering.md)
- [Cross-references](../features/cross-references.md): a reference prints the number as the header does
