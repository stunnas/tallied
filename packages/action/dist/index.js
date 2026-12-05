import { createRequire } from "node:module";
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __require = /* @__PURE__ */ createRequire(import.meta.url);

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/identity.js
var require_identity = __commonJS(function(exports) {
  var ALIAS = Symbol.for("yaml.alias");
  var DOC = Symbol.for("yaml.document");
  var MAP = Symbol.for("yaml.map");
  var PAIR = Symbol.for("yaml.pair");
  var SCALAR = Symbol.for("yaml.scalar");
  var SEQ = Symbol.for("yaml.seq");
  var NODE_TYPE = Symbol.for("yaml.node.type");
  var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
  var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
  var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
  var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
  var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
  var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
  function isCollection(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case MAP:
        case SEQ:
          return true;
      }
    return false;
  }
  function isNode(node) {
    if (node && typeof node === "object")
      switch (node[NODE_TYPE]) {
        case ALIAS:
        case MAP:
        case SCALAR:
        case SEQ:
          return true;
      }
    return false;
  }
  var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;
  exports.ALIAS = ALIAS;
  exports.DOC = DOC;
  exports.MAP = MAP;
  exports.NODE_TYPE = NODE_TYPE;
  exports.PAIR = PAIR;
  exports.SCALAR = SCALAR;
  exports.SEQ = SEQ;
  exports.hasAnchor = hasAnchor;
  exports.isAlias = isAlias;
  exports.isCollection = isCollection;
  exports.isDocument = isDocument;
  exports.isMap = isMap;
  exports.isNode = isNode;
  exports.isPair = isPair;
  exports.isScalar = isScalar;
  exports.isSeq = isSeq;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/visit.js
var require_visit = __commonJS(function(exports) {
  var identity = require_identity();
  var BREAK = Symbol("break visit");
  var SKIP = Symbol("skip children");
  var REMOVE = Symbol("remove node");
  function visit(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (identity.isDocument(node)) {
      const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      visit_(null, node, visitor_, Object.freeze([]));
  }
  visit.BREAK = BREAK;
  visit.SKIP = SKIP;
  visit.REMOVE = REMOVE;
  function visit_(key, node, visitor, path) {
    const ctrl = callVisitor(key, node, visitor, path);
    if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
      replaceNode(key, path, ctrl);
      return visit_(key, ctrl, visitor, path);
    }
    if (typeof ctrl !== "symbol") {
      if (identity.isCollection(node)) {
        path = Object.freeze(path.concat(node));
        for (let i = 0;i < node.items.length; ++i) {
          const ci = visit_(i, node.items[i], visitor, path);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (identity.isPair(node)) {
        path = Object.freeze(path.concat(node));
        const ck = visit_("key", node.key, visitor, path);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = visit_("value", node.value, visitor, path);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  async function visitAsync(node, visitor) {
    const visitor_ = initVisitor(visitor);
    if (identity.isDocument(node)) {
      const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
      if (cd === REMOVE)
        node.contents = null;
    } else
      await visitAsync_(null, node, visitor_, Object.freeze([]));
  }
  visitAsync.BREAK = BREAK;
  visitAsync.SKIP = SKIP;
  visitAsync.REMOVE = REMOVE;
  async function visitAsync_(key, node, visitor, path) {
    const ctrl = await callVisitor(key, node, visitor, path);
    if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
      replaceNode(key, path, ctrl);
      return visitAsync_(key, ctrl, visitor, path);
    }
    if (typeof ctrl !== "symbol") {
      if (identity.isCollection(node)) {
        path = Object.freeze(path.concat(node));
        for (let i = 0;i < node.items.length; ++i) {
          const ci = await visitAsync_(i, node.items[i], visitor, path);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            node.items.splice(i, 1);
            i -= 1;
          }
        }
      } else if (identity.isPair(node)) {
        path = Object.freeze(path.concat(node));
        const ck = await visitAsync_("key", node.key, visitor, path);
        if (ck === BREAK)
          return BREAK;
        else if (ck === REMOVE)
          node.key = null;
        const cv = await visitAsync_("value", node.value, visitor, path);
        if (cv === BREAK)
          return BREAK;
        else if (cv === REMOVE)
          node.value = null;
      }
    }
    return ctrl;
  }
  function initVisitor(visitor) {
    if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
      return Object.assign({
        Alias: visitor.Node,
        Map: visitor.Node,
        Scalar: visitor.Node,
        Seq: visitor.Node
      }, visitor.Value && {
        Map: visitor.Value,
        Scalar: visitor.Value,
        Seq: visitor.Value
      }, visitor.Collection && {
        Map: visitor.Collection,
        Seq: visitor.Collection
      }, visitor);
    }
    return visitor;
  }
  function callVisitor(key, node, visitor, path) {
    if (typeof visitor === "function")
      return visitor(key, node, path);
    if (identity.isMap(node))
      return visitor.Map?.(key, node, path);
    if (identity.isSeq(node))
      return visitor.Seq?.(key, node, path);
    if (identity.isPair(node))
      return visitor.Pair?.(key, node, path);
    if (identity.isScalar(node))
      return visitor.Scalar?.(key, node, path);
    if (identity.isAlias(node))
      return visitor.Alias?.(key, node, path);
    return;
  }
  function replaceNode(key, path, node) {
    const parent = path[path.length - 1];
    if (identity.isCollection(parent)) {
      parent.items[key] = node;
    } else if (identity.isPair(parent)) {
      if (key === "key")
        parent.key = node;
      else
        parent.value = node;
    } else if (identity.isDocument(parent)) {
      parent.contents = node;
    } else {
      const pt = identity.isAlias(parent) ? "alias" : "scalar";
      throw new Error(`Cannot replace node with ${pt} parent`);
    }
  }
  exports.visit = visit;
  exports.visitAsync = visitAsync;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/doc/directives.js
var require_directives = __commonJS(function(exports) {
  var identity = require_identity();
  var visit = require_visit();
  var escapeChars = {
    "!": "%21",
    ",": "%2C",
    "[": "%5B",
    "]": "%5D",
    "{": "%7B",
    "}": "%7D"
  };
  var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);

  class Directives {
    constructor(yaml, tags) {
      this.docStart = null;
      this.docEnd = false;
      this.yaml = Object.assign({}, Directives.defaultYaml, yaml);
      this.tags = Object.assign({}, Directives.defaultTags, tags);
    }
    clone() {
      const copy = new Directives(this.yaml, this.tags);
      copy.docStart = this.docStart;
      return copy;
    }
    atDocument() {
      const res = new Directives(this.yaml, this.tags);
      switch (this.yaml.version) {
        case "1.1":
          this.atNextDocument = true;
          break;
        case "1.2":
          this.atNextDocument = false;
          this.yaml = {
            explicit: Directives.defaultYaml.explicit,
            version: "1.2"
          };
          this.tags = Object.assign({}, Directives.defaultTags);
          break;
      }
      return res;
    }
    add(line, onError) {
      if (this.atNextDocument) {
        this.yaml = { explicit: Directives.defaultYaml.explicit, version: "1.1" };
        this.tags = Object.assign({}, Directives.defaultTags);
        this.atNextDocument = false;
      }
      const parts = line.trim().split(/[ \t]+/);
      const name = parts.shift();
      switch (name) {
        case "%TAG": {
          if (parts.length !== 2) {
            onError(0, "%TAG directive should contain exactly two parts");
            if (parts.length < 2)
              return false;
          }
          const [handle, prefix] = parts;
          this.tags[handle] = prefix;
          return true;
        }
        case "%YAML": {
          this.yaml.explicit = true;
          if (parts.length !== 1) {
            onError(0, "%YAML directive should contain exactly one part");
            return false;
          }
          const [version] = parts;
          if (version === "1.1" || version === "1.2") {
            this.yaml.version = version;
            return true;
          } else {
            const isValid = /^\d+\.\d+$/.test(version);
            onError(6, `Unsupported YAML version ${version}`, isValid);
            return false;
          }
        }
        default:
          onError(0, `Unknown directive ${name}`, true);
          return false;
      }
    }
    tagName(source, onError) {
      if (source === "!")
        return "!";
      if (source[0] !== "!") {
        onError(`Not a valid tag: ${source}`);
        return null;
      }
      if (source[1] === "<") {
        const verbatim = source.slice(2, -1);
        if (verbatim === "!" || verbatim === "!!") {
          onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
          return null;
        }
        if (source[source.length - 1] !== ">")
          onError("Verbatim tags must end with a >");
        return verbatim;
      }
      const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
      if (!suffix)
        onError(`The ${source} tag has no suffix`);
      const prefix = this.tags[handle];
      if (prefix) {
        try {
          return prefix + decodeURIComponent(suffix);
        } catch (error) {
          onError(String(error));
          return null;
        }
      }
      if (handle === "!")
        return source;
      onError(`Could not resolve tag: ${source}`);
      return null;
    }
    tagString(tag) {
      for (const [handle, prefix] of Object.entries(this.tags)) {
        if (tag.startsWith(prefix))
          return handle + escapeTagName(tag.substring(prefix.length));
      }
      return tag[0] === "!" ? tag : `!<${tag}>`;
    }
    toString(doc) {
      const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
      const tagEntries = Object.entries(this.tags);
      let tagNames;
      if (doc && tagEntries.length > 0 && identity.isNode(doc.contents)) {
        const tags = {};
        visit.visit(doc.contents, (_key, node) => {
          if (identity.isNode(node) && node.tag)
            tags[node.tag] = true;
        });
        tagNames = Object.keys(tags);
      } else
        tagNames = [];
      for (const [handle, prefix] of tagEntries) {
        if (handle === "!!" && prefix === "tag:yaml.org,2002:")
          continue;
        if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
          lines.push(`%TAG ${handle} ${prefix}`);
      }
      return lines.join(`
`);
    }
  }
  Directives.defaultYaml = { explicit: false, version: "1.2" };
  Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
  exports.Directives = Directives;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/doc/anchors.js
var require_anchors = __commonJS(function(exports) {
  var identity = require_identity();
  var visit = require_visit();
  function anchorIsValid(anchor) {
    if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
      const sa = JSON.stringify(anchor);
      const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
      throw new Error(msg);
    }
    return true;
  }
  function anchorNames(root) {
    const anchors = new Set;
    visit.visit(root, {
      Value(_key, node) {
        if (node.anchor)
          anchors.add(node.anchor);
      }
    });
    return anchors;
  }
  function findNewAnchor(prefix, exclude) {
    for (let i = 1;; ++i) {
      const name = `${prefix}${i}`;
      if (!exclude.has(name))
        return name;
    }
  }
  function createNodeAnchors(doc, prefix) {
    const aliasObjects = [];
    const sourceObjects = new Map;
    let prevAnchors = null;
    return {
      onAnchor: (source) => {
        aliasObjects.push(source);
        prevAnchors ?? (prevAnchors = anchorNames(doc));
        const anchor = findNewAnchor(prefix, prevAnchors);
        prevAnchors.add(anchor);
        return anchor;
      },
      setAnchors: () => {
        for (const source of aliasObjects) {
          const ref = sourceObjects.get(source);
          if (typeof ref === "object" && ref.anchor && (identity.isScalar(ref.node) || identity.isCollection(ref.node))) {
            ref.node.anchor = ref.anchor;
          } else {
            const error = new Error("Failed to resolve repeated object (this should not happen)");
            error.source = source;
            throw error;
          }
        }
      },
      sourceObjects
    };
  }
  exports.anchorIsValid = anchorIsValid;
  exports.anchorNames = anchorNames;
  exports.createNodeAnchors = createNodeAnchors;
  exports.findNewAnchor = findNewAnchor;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/doc/applyReviver.js
var require_applyReviver = __commonJS(function(exports) {
  function applyReviver(reviver, obj, key, val) {
    if (val && typeof val === "object") {
      if (Array.isArray(val)) {
        for (let i = 0, len = val.length;i < len; ++i) {
          const v0 = val[i];
          const v1 = applyReviver(reviver, val, String(i), v0);
          if (v1 === undefined)
            delete val[i];
          else if (v1 !== v0)
            val[i] = v1;
        }
      } else if (val instanceof Map) {
        for (const k of Array.from(val.keys())) {
          const v0 = val.get(k);
          const v1 = applyReviver(reviver, val, k, v0);
          if (v1 === undefined)
            val.delete(k);
          else if (v1 !== v0)
            val.set(k, v1);
        }
      } else if (val instanceof Set) {
        for (const v0 of Array.from(val)) {
          const v1 = applyReviver(reviver, val, v0, v0);
          if (v1 === undefined)
            val.delete(v0);
          else if (v1 !== v0) {
            val.delete(v0);
            val.add(v1);
          }
        }
      } else {
        for (const [k, v0] of Object.entries(val)) {
          const v1 = applyReviver(reviver, val, k, v0);
          if (v1 === undefined)
            delete val[k];
          else if (v1 !== v0)
            val[k] = v1;
        }
      }
    }
    return reviver.call(obj, key, val);
  }
  exports.applyReviver = applyReviver;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/toJS.js
var require_toJS = __commonJS(function(exports) {
  var identity = require_identity();
  function toJS(value, arg, ctx) {
    if (Array.isArray(value))
      return value.map((v, i) => toJS(v, String(i), ctx));
    if (value && typeof value.toJSON === "function") {
      if (!ctx || !identity.hasAnchor(value))
        return value.toJSON(arg, ctx);
      const data = { aliasCount: 0, count: 1, res: undefined };
      ctx.anchors.set(value, data);
      ctx.onCreate = (res) => {
        data.res = res;
        delete ctx.onCreate;
      };
      const res = value.toJSON(arg, ctx);
      if (ctx.onCreate)
        ctx.onCreate(res);
      return res;
    }
    if (typeof value === "bigint" && !ctx?.keep)
      return Number(value);
    return value;
  }
  exports.toJS = toJS;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/Node.js
var require_Node = __commonJS(function(exports) {
  var applyReviver = require_applyReviver();
  var identity = require_identity();
  var toJS = require_toJS();

  class NodeBase {
    constructor(type) {
      Object.defineProperty(this, identity.NODE_TYPE, { value: type });
    }
    clone() {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      if (!identity.isDocument(doc))
        throw new TypeError("A document argument is required");
      const ctx = {
        anchors: new Map,
        doc,
        keep: true,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS.toJS(this, "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res } of ctx.anchors.values())
          onAnchor(res, count);
      return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
    }
  }
  exports.NodeBase = NodeBase;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/Alias.js
var require_Alias = __commonJS(function(exports) {
  var anchors = require_anchors();
  var visit = require_visit();
  var identity = require_identity();
  var Node = require_Node();
  var toJS = require_toJS();

  class Alias extends Node.NodeBase {
    constructor(source) {
      super(identity.ALIAS);
      this.source = source;
      Object.defineProperty(this, "tag", {
        set() {
          throw new Error("Alias nodes cannot have tags");
        }
      });
    }
    resolve(doc, ctx) {
      if (ctx?.maxAliasCount === 0)
        throw new ReferenceError("Alias resolution is disabled");
      let nodes;
      if (ctx?.aliasResolveCache) {
        nodes = ctx.aliasResolveCache;
      } else {
        nodes = [];
        visit.visit(doc, {
          Node: (_key, node) => {
            if (identity.isAlias(node) || identity.hasAnchor(node))
              nodes.push(node);
          }
        });
        if (ctx)
          ctx.aliasResolveCache = nodes;
      }
      let found = undefined;
      for (const node of nodes) {
        if (node === this)
          break;
        if (node.anchor === this.source)
          found = node;
      }
      if (found && ctx) {
        const { anchors, doc, maxAliasCount } = ctx;
        let data = anchors.get(found);
        if (!data) {
          toJS.toJS(found, null, ctx);
          data = anchors.get(found);
        }
        if (data?.res === undefined) {
          const msg = "This should not happen: Alias anchor was not resolved?";
          throw new ReferenceError(msg);
        }
        if (maxAliasCount >= 0) {
          data.count += 1;
          if (data.aliasCount === 0)
            data.aliasCount = getAliasCount(doc, found, anchors);
          if (data.count * data.aliasCount > maxAliasCount) {
            const msg = "Excessive alias count indicates a resource exhaustion attack";
            throw new ReferenceError(msg);
          }
        }
      }
      return found;
    }
    toJSON(_arg, ctx) {
      if (!ctx)
        return { source: this.source };
      const source = this.resolve(ctx.doc, ctx);
      if (!source) {
        const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new ReferenceError(msg);
      }
      return ctx.anchors.get(source).res;
    }
    toString(ctx, _onComment, _onChompKeep) {
      const src = `*${this.source}`;
      if (ctx) {
        anchors.anchorIsValid(this.source);
        if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new Error(msg);
        }
        if (ctx.implicitKey)
          return `${src} `;
      }
      return src;
    }
  }
  function getAliasCount(doc, node, anchors) {
    if (identity.isAlias(node)) {
      const source = node.resolve(doc);
      const anchor = anchors && source && anchors.get(source);
      return anchor ? anchor.count * anchor.aliasCount : 0;
    } else if (identity.isCollection(node)) {
      let count = 0;
      for (const item of node.items) {
        const c = getAliasCount(doc, item, anchors);
        if (c > count)
          count = c;
      }
      return count;
    } else if (identity.isPair(node)) {
      const kc = getAliasCount(doc, node.key, anchors);
      const vc = getAliasCount(doc, node.value, anchors);
      return Math.max(kc, vc);
    }
    return 1;
  }
  exports.Alias = Alias;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/Scalar.js
var require_Scalar = __commonJS(function(exports) {
  var identity = require_identity();
  var Node = require_Node();
  var toJS = require_toJS();
  var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";

  class Scalar extends Node.NodeBase {
    constructor(value) {
      super(identity.SCALAR);
      this.value = value;
    }
    toJSON(arg, ctx) {
      return ctx?.keep ? this.value : toJS.toJS(this.value, arg, ctx);
    }
    toString() {
      return String(this.value);
    }
  }
  Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
  Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
  Scalar.PLAIN = "PLAIN";
  Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
  Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";
  exports.Scalar = Scalar;
  exports.isScalarValue = isScalarValue;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/doc/createNode.js
var require_createNode = __commonJS(function(exports) {
  var Alias = require_Alias();
  var identity = require_identity();
  var Scalar = require_Scalar();
  var defaultTagPrefix = "tag:yaml.org,2002:";
  function findTagObject(value, tagName, tags) {
    if (tagName) {
      const match = tags.filter((t) => t.tag === tagName);
      const tagObj = match.find((t) => !t.format) ?? match[0];
      if (!tagObj)
        throw new Error(`Tag ${tagName} not found`);
      return tagObj;
    }
    return tags.find((t) => t.identify?.(value) && !t.format);
  }
  function createNode(value, tagName, ctx) {
    if (identity.isDocument(value))
      value = value.contents;
    if (identity.isNode(value))
      return value;
    if (identity.isPair(value)) {
      const map = ctx.schema[identity.MAP].createNode?.(ctx.schema, null, ctx);
      map.items.push(value);
      return map;
    }
    if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
      value = value.valueOf();
    }
    const { aliasDuplicateObjects, onAnchor, onTagObj, schema, sourceObjects } = ctx;
    let ref = undefined;
    if (aliasDuplicateObjects && value && typeof value === "object") {
      ref = sourceObjects.get(value);
      if (ref) {
        ref.anchor ?? (ref.anchor = onAnchor(value));
        return new Alias.Alias(ref.anchor);
      } else {
        ref = { anchor: null, node: null };
        sourceObjects.set(value, ref);
      }
    }
    if (tagName?.startsWith("!!"))
      tagName = defaultTagPrefix + tagName.slice(2);
    let tagObj = findTagObject(value, tagName, schema.tags);
    if (!tagObj) {
      if (value && typeof value.toJSON === "function") {
        value = value.toJSON();
      }
      if (!value || typeof value !== "object") {
        const node = new Scalar.Scalar(value);
        if (ref)
          ref.node = node;
        return node;
      }
      tagObj = value instanceof Map ? schema[identity.MAP] : (Symbol.iterator in Object(value)) ? schema[identity.SEQ] : schema[identity.MAP];
    }
    if (onTagObj) {
      onTagObj(tagObj);
      delete ctx.onTagObj;
    }
    const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar.Scalar(value);
    if (tagName)
      node.tag = tagName;
    else if (!tagObj.default)
      node.tag = tagObj.tag;
    if (ref)
      ref.node = node;
    return node;
  }
  exports.createNode = createNode;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/Collection.js
var require_Collection = __commonJS(function(exports) {
  var createNode = require_createNode();
  var identity = require_identity();
  var Node = require_Node();
  function collectionFromPath(schema, path, value) {
    let v = value;
    for (let i = path.length - 1;i >= 0; --i) {
      const k = path[i];
      if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
        const a = [];
        a[k] = v;
        v = a;
      } else {
        v = new Map([[k, v]]);
      }
    }
    return createNode.createNode(v, undefined, {
      aliasDuplicateObjects: false,
      keepUndefined: false,
      onAnchor: () => {
        throw new Error("This should not happen, please report a bug.");
      },
      schema,
      sourceObjects: new Map
    });
  }
  var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;

  class Collection extends Node.NodeBase {
    constructor(type, schema) {
      super(type);
      Object.defineProperty(this, "schema", {
        value: schema,
        configurable: true,
        enumerable: false,
        writable: true
      });
    }
    clone(schema) {
      const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      if (schema)
        copy.schema = schema;
      copy.items = copy.items.map((it) => identity.isNode(it) || identity.isPair(it) ? it.clone(schema) : it);
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    addIn(path, value) {
      if (isEmptyPath(path))
        this.add(value);
      else {
        const [key, ...rest] = path;
        const node = this.get(key, true);
        if (identity.isCollection(node))
          node.addIn(rest, value);
        else if (node === undefined && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
    deleteIn(path) {
      const [key, ...rest] = path;
      if (rest.length === 0)
        return this.delete(key);
      const node = this.get(key, true);
      if (identity.isCollection(node))
        return node.deleteIn(rest);
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
    getIn(path, keepScalar) {
      const [key, ...rest] = path;
      const node = this.get(key, true);
      if (rest.length === 0)
        return !keepScalar && identity.isScalar(node) ? node.value : node;
      else
        return identity.isCollection(node) ? node.getIn(rest, keepScalar) : undefined;
    }
    hasAllNullValues(allowScalar) {
      return this.items.every((node) => {
        if (!identity.isPair(node))
          return false;
        const n = node.value;
        return n == null || allowScalar && identity.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
      });
    }
    hasIn(path) {
      const [key, ...rest] = path;
      if (rest.length === 0)
        return this.has(key);
      const node = this.get(key, true);
      return identity.isCollection(node) ? node.hasIn(rest) : false;
    }
    setIn(path, value) {
      const [key, ...rest] = path;
      if (rest.length === 0) {
        this.set(key, value);
      } else {
        const node = this.get(key, true);
        if (identity.isCollection(node))
          node.setIn(rest, value);
        else if (node === undefined && this.schema)
          this.set(key, collectionFromPath(this.schema, rest, value));
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
    }
  }
  exports.Collection = Collection;
  exports.collectionFromPath = collectionFromPath;
  exports.isEmptyPath = isEmptyPath;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringifyComment.js
var require_stringifyComment = __commonJS(function(exports) {
  var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
  function indentComment(comment, indent) {
    if (/^\n+$/.test(comment))
      return comment.substring(1);
    return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
  }
  var lineComment = (str, indent, comment) => str.endsWith(`
`) ? indentComment(comment, indent) : comment.includes(`
`) ? `
` + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;
  exports.indentComment = indentComment;
  exports.lineComment = lineComment;
  exports.stringifyComment = stringifyComment;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/foldFlowLines.js
var require_foldFlowLines = __commonJS(function(exports) {
  var FOLD_FLOW = "flow";
  var FOLD_BLOCK = "block";
  var FOLD_QUOTED = "quoted";
  function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
    if (!lineWidth || lineWidth < 0)
      return text;
    if (lineWidth < minContentWidth)
      minContentWidth = 0;
    const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
    if (text.length <= endStep)
      return text;
    const folds = [];
    const escapedFolds = {};
    let end = lineWidth - indent.length;
    if (typeof indentAtStart === "number") {
      if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
        folds.push(0);
      else
        end = lineWidth - indentAtStart;
    }
    let split = undefined;
    let prev = undefined;
    let overflow = false;
    let i = -1;
    let escStart = -1;
    let escEnd = -1;
    if (mode === FOLD_BLOCK) {
      i = consumeMoreIndentedLines(text, i, indent.length);
      if (i !== -1)
        end = i + endStep;
    }
    for (let ch;ch = text[i += 1]; ) {
      if (mode === FOLD_QUOTED && ch === "\\") {
        escStart = i;
        switch (text[i + 1]) {
          case "x":
            i += 3;
            break;
          case "u":
            i += 5;
            break;
          case "U":
            i += 9;
            break;
          default:
            i += 1;
        }
        escEnd = i;
      }
      if (ch === `
`) {
        if (mode === FOLD_BLOCK)
          i = consumeMoreIndentedLines(text, i, indent.length);
        end = i + indent.length + endStep;
        split = undefined;
      } else {
        if (ch === " " && prev && prev !== " " && prev !== `
` && prev !== "\t") {
          const next = text[i + 1];
          if (next && next !== " " && next !== `
` && next !== "\t")
            split = i;
        }
        if (i >= end) {
          if (split) {
            folds.push(split);
            end = split + endStep;
            split = undefined;
          } else if (mode === FOLD_QUOTED) {
            while (prev === " " || prev === "\t") {
              prev = ch;
              ch = text[i += 1];
              overflow = true;
            }
            const j = i > escEnd + 1 ? i - 2 : escStart - 1;
            if (escapedFolds[j])
              return text;
            folds.push(j);
            escapedFolds[j] = true;
            end = j + endStep;
            split = undefined;
          } else {
            overflow = true;
          }
        }
      }
      prev = ch;
    }
    if (overflow && onOverflow)
      onOverflow();
    if (folds.length === 0)
      return text;
    if (onFold)
      onFold();
    let res = text.slice(0, folds[0]);
    for (let i = 0;i < folds.length; ++i) {
      const fold = folds[i];
      const end = folds[i + 1] || text.length;
      if (fold === 0)
        res = `
${indent}${text.slice(0, end)}`;
      else {
        if (mode === FOLD_QUOTED && escapedFolds[fold])
          res += `${text[fold]}\\`;
        res += `
${indent}${text.slice(fold + 1, end)}`;
      }
    }
    return res;
  }
  function consumeMoreIndentedLines(text, i, indent) {
    let end = i;
    let start = i + 1;
    let ch = text[start];
    while (ch === " " || ch === "\t") {
      if (i < start + indent) {
        ch = text[++i];
      } else {
        do {
          ch = text[++i];
        } while (ch && ch !== `
`);
        end = i;
        start = i + 1;
        ch = text[start];
      }
    }
    return end;
  }
  exports.FOLD_BLOCK = FOLD_BLOCK;
  exports.FOLD_FLOW = FOLD_FLOW;
  exports.FOLD_QUOTED = FOLD_QUOTED;
  exports.foldFlowLines = foldFlowLines;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringifyString.js
var require_stringifyString = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var foldFlowLines = require_foldFlowLines();
  var getFoldOptions = (ctx, isBlock) => ({
    indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
    lineWidth: ctx.options.lineWidth,
    minContentWidth: ctx.options.minContentWidth
  });
  var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
  function lineLengthOverLimit(str, lineWidth, indentLength) {
    if (!lineWidth || lineWidth < 0)
      return false;
    const limit = lineWidth - indentLength;
    const strLen = str.length;
    if (strLen <= limit)
      return false;
    for (let i = 0, start = 0;i < strLen; ++i) {
      if (str[i] === `
`) {
        if (i - start > limit)
          return true;
        start = i + 1;
        if (strLen - start <= limit)
          return false;
      }
    }
    return true;
  }
  function doubleQuotedString(value, ctx) {
    const json = JSON.stringify(value);
    if (ctx.options.doubleQuotedAsJSON)
      return json;
    const { implicitKey } = ctx;
    const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
    const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
    let str = "";
    let start = 0;
    for (let i = 0, ch = json[i];ch; ch = json[++i]) {
      if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
        str += json.slice(start, i) + "\\ ";
        i += 1;
        start = i;
        ch = "\\";
      }
      if (ch === "\\")
        switch (json[i + 1]) {
          case "u":
            {
              str += json.slice(start, i);
              const code = json.substr(i + 2, 4);
              switch (code) {
                case "0000":
                  str += "\\0";
                  break;
                case "0007":
                  str += "\\a";
                  break;
                case "000b":
                  str += "\\v";
                  break;
                case "001b":
                  str += "\\e";
                  break;
                case "0085":
                  str += "\\N";
                  break;
                case "00a0":
                  str += "\\_";
                  break;
                case "2028":
                  str += "\\L";
                  break;
                case "2029":
                  str += "\\P";
                  break;
                default:
                  if (code.substr(0, 2) === "00")
                    str += "\\x" + code.substr(2);
                  else
                    str += json.substr(i, 6);
              }
              i += 5;
              start = i + 1;
            }
            break;
          case "n":
            if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
              i += 1;
            } else {
              str += json.slice(start, i) + `

`;
              while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                str += `
`;
                i += 2;
              }
              str += indent;
              if (json[i + 2] === " ")
                str += "\\";
              i += 1;
              start = i + 1;
            }
            break;
          default:
            i += 1;
        }
    }
    str = start ? str + json.slice(start) : json;
    return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
  }
  function singleQuotedString(value, ctx) {
    if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes(`
`) || /[ \t]\n|\n[ \t]/.test(value))
      return doubleQuotedString(value, ctx);
    const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
    const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
    return ctx.implicitKey ? res : foldFlowLines.foldFlowLines(res, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function quotedString(value, ctx) {
    const { singleQuote } = ctx.options;
    let qs;
    if (singleQuote === false)
      qs = doubleQuotedString;
    else {
      const hasDouble = value.includes('"');
      const hasSingle = value.includes("'");
      if (hasDouble && !hasSingle)
        qs = singleQuotedString;
      else if (hasSingle && !hasDouble)
        qs = doubleQuotedString;
      else
        qs = singleQuote ? singleQuotedString : doubleQuotedString;
    }
    return qs(value, ctx);
  }
  var blockEndNewlines;
  try {
    blockEndNewlines = new RegExp(`(^|(?<!
))
+(?!
|$)`, "g");
  } catch {
    blockEndNewlines = /\n+(?!\n|$)/g;
  }
  function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
    const { blockQuote, commentString, lineWidth } = ctx.options;
    if (!blockQuote || /\n[\t ]+$/.test(value)) {
      return quotedString(value, ctx);
    }
    const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
    const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.Scalar.BLOCK_FOLDED ? false : type === Scalar.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
    if (!value)
      return literal ? `|
` : `>
`;
    let chomp;
    let endStart;
    for (endStart = value.length;endStart > 0; --endStart) {
      const ch = value[endStart - 1];
      if (ch !== `
` && ch !== "\t" && ch !== " ")
        break;
    }
    let end = value.substring(endStart);
    const endNlPos = end.indexOf(`
`);
    if (endNlPos === -1) {
      chomp = "-";
    } else if (value === end || endNlPos !== end.length - 1) {
      chomp = "+";
      if (onChompKeep)
        onChompKeep();
    } else {
      chomp = "";
    }
    if (end) {
      value = value.slice(0, -end.length);
      if (end[end.length - 1] === `
`)
        end = end.slice(0, -1);
      end = end.replace(blockEndNewlines, `$&${indent}`);
    }
    let startWithSpace = false;
    let startEnd;
    let startNlPos = -1;
    for (startEnd = 0;startEnd < value.length; ++startEnd) {
      const ch = value[startEnd];
      if (ch === " ")
        startWithSpace = true;
      else if (ch === `
`)
        startNlPos = startEnd;
      else
        break;
    }
    let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
    if (start) {
      value = value.substring(start.length);
      start = start.replace(/\n+/g, `$&${indent}`);
    }
    const indentSize = indent ? "2" : "1";
    let header = (startWithSpace ? indentSize : "") + chomp;
    if (comment) {
      header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
      if (onComment)
        onComment();
    }
    if (!literal) {
      const foldedValue = value.replace(/\n+/g, `
$&`).replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
      let literalFallback = false;
      const foldOptions = getFoldOptions(ctx, true);
      if (blockQuote !== "folded" && type !== Scalar.Scalar.BLOCK_FOLDED) {
        foldOptions.onOverflow = () => {
          literalFallback = true;
        };
      }
      const body = foldFlowLines.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines.FOLD_BLOCK, foldOptions);
      if (!literalFallback)
        return `>${header}
${indent}${body}`;
    }
    value = value.replace(/\n+/g, `$&${indent}`);
    return `|${header}
${indent}${start}${value}${end}`;
  }
  function plainString(item, ctx, onComment, onChompKeep) {
    const { type, value } = item;
    const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
    if (implicitKey && value.includes(`
`) || inFlow && /[[\]{},]/.test(value)) {
      return quotedString(value, ctx);
    }
    if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
      return implicitKey || inFlow || !value.includes(`
`) ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
    }
    if (!implicitKey && !inFlow && type !== Scalar.Scalar.PLAIN && value.includes(`
`)) {
      return blockString(item, ctx, onComment, onChompKeep);
    }
    if (containsDocumentMarker(value)) {
      if (indent === "") {
        ctx.forceBlockIndent = true;
        return blockString(item, ctx, onComment, onChompKeep);
      } else if (implicitKey && indent === indentStep) {
        return quotedString(value, ctx);
      }
    }
    const str = value.replace(/\n+/g, `$&
${indent}`);
    if (actualString) {
      const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
      const { compat, tags } = ctx.doc.schema;
      if (tags.some(test) || compat?.some(test))
        return quotedString(value, ctx);
    }
    return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
  }
  function stringifyString(item, ctx, onComment, onChompKeep) {
    const { implicitKey, inFlow } = ctx;
    const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
    let { type } = item;
    if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
      if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
        type = Scalar.Scalar.QUOTE_DOUBLE;
    }
    const _stringify = (_type) => {
      switch (_type) {
        case Scalar.Scalar.BLOCK_FOLDED:
        case Scalar.Scalar.BLOCK_LITERAL:
          return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
        case Scalar.Scalar.QUOTE_DOUBLE:
          return doubleQuotedString(ss.value, ctx);
        case Scalar.Scalar.QUOTE_SINGLE:
          return singleQuotedString(ss.value, ctx);
        case Scalar.Scalar.PLAIN:
          return plainString(ss, ctx, onComment, onChompKeep);
        default:
          return null;
      }
    };
    let res = _stringify(type);
    if (res === null) {
      const { defaultKeyType, defaultStringType } = ctx.options;
      const t = implicitKey && defaultKeyType || defaultStringType;
      res = _stringify(t);
      if (res === null)
        throw new Error(`Unsupported default string type ${t}`);
    }
    return res;
  }
  exports.stringifyString = stringifyString;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringify.js
var require_stringify = __commonJS(function(exports) {
  var anchors = require_anchors();
  var identity = require_identity();
  var stringifyComment = require_stringifyComment();
  var stringifyString = require_stringifyString();
  function createStringifyContext(doc, options) {
    const opt = Object.assign({
      blockQuote: true,
      commentString: stringifyComment.stringifyComment,
      defaultKeyType: null,
      defaultStringType: "PLAIN",
      directives: null,
      doubleQuotedAsJSON: false,
      doubleQuotedMinMultiLineLength: 40,
      falseStr: "false",
      flowCollectionPadding: true,
      indentSeq: true,
      lineWidth: 80,
      minContentWidth: 20,
      nullStr: "null",
      simpleKeys: false,
      singleQuote: null,
      trailingComma: false,
      trueStr: "true",
      verifyAliasOrder: true
    }, doc.schema.toStringOptions, options);
    let inFlow;
    switch (opt.collectionStyle) {
      case "block":
        inFlow = false;
        break;
      case "flow":
        inFlow = true;
        break;
      default:
        inFlow = null;
    }
    return {
      anchors: new Set,
      doc,
      flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
      indent: "",
      indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
      inFlow,
      options: opt
    };
  }
  function getTagObject(tags, item) {
    if (item.tag) {
      const match = tags.filter((t) => t.tag === item.tag);
      if (match.length > 0)
        return match.find((t) => t.format === item.format) ?? match[0];
    }
    let tagObj = undefined;
    let obj;
    if (identity.isScalar(item)) {
      obj = item.value;
      let match = tags.filter((t) => t.identify?.(obj));
      if (match.length > 1) {
        const testMatch = match.filter((t) => t.test);
        if (testMatch.length > 0)
          match = testMatch;
      }
      tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
    } else {
      obj = item;
      tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
    }
    if (!tagObj) {
      const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
      throw new Error(`Tag not resolved for ${name} value`);
    }
    return tagObj;
  }
  function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
    if (!doc.directives)
      return "";
    const props = [];
    const anchor = (identity.isScalar(node) || identity.isCollection(node)) && node.anchor;
    if (anchor && anchors.anchorIsValid(anchor)) {
      anchors$1.add(anchor);
      props.push(`&${anchor}`);
    }
    const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
    if (tag)
      props.push(doc.directives.tagString(tag));
    return props.join(" ");
  }
  function stringify(item, ctx, onComment, onChompKeep) {
    if (identity.isPair(item))
      return item.toString(ctx, onComment, onChompKeep);
    if (identity.isAlias(item)) {
      if (ctx.doc.directives)
        return item.toString(ctx);
      if (ctx.resolvedAliases?.has(item)) {
        throw new TypeError(`Cannot stringify circular structure without alias nodes`);
      } else {
        if (ctx.resolvedAliases)
          ctx.resolvedAliases.add(item);
        else
          ctx.resolvedAliases = new Set([item]);
        item = item.resolve(ctx.doc);
      }
    }
    let tagObj = undefined;
    const node = identity.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
    tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
    const props = stringifyProps(node, tagObj, ctx);
    if (props.length > 0)
      ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
    const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
    if (!props)
      return str;
    return identity.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
  }
  exports.createStringifyContext = createStringifyContext;
  exports.stringify = stringify;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringifyPair.js
var require_stringifyPair = __commonJS(function(exports) {
  var identity = require_identity();
  var Scalar = require_Scalar();
  var stringify = require_stringify();
  var stringifyComment = require_stringifyComment();
  function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
    const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
    let keyComment = identity.isNode(key) && key.comment || null;
    if (simpleKeys) {
      if (keyComment) {
        throw new Error("With simple keys, key nodes cannot have comments");
      }
      if (identity.isCollection(key) || !identity.isNode(key) && typeof key === "object") {
        const msg = "With simple keys, collection cannot be used as a key value";
        throw new Error(msg);
      }
    }
    let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || identity.isCollection(key) || (identity.isScalar(key) ? key.type === Scalar.Scalar.BLOCK_FOLDED || key.type === Scalar.Scalar.BLOCK_LITERAL : typeof key === "object"));
    ctx = Object.assign({}, ctx, {
      allNullValues: false,
      implicitKey: !explicitKey && (simpleKeys || !allNullValues),
      indent: indent + indentStep
    });
    let keyCommentDone = false;
    let chompKeep = false;
    let str = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
    if (!explicitKey && !ctx.inFlow && str.length > 1024) {
      if (simpleKeys)
        throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
      explicitKey = true;
    }
    if (ctx.inFlow) {
      if (allNullValues || value == null) {
        if (keyCommentDone && onComment)
          onComment();
        return str === "" ? "?" : explicitKey ? `? ${str}` : str;
      }
    } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
      str = `? ${str}`;
      if (keyComment && !keyCommentDone) {
        str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    if (keyCommentDone)
      keyComment = null;
    if (explicitKey) {
      if (keyComment)
        str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
      str = `? ${str}
${indent}:`;
    } else {
      str = `${str}:`;
      if (keyComment)
        str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
    }
    let vsb, vcb, valueComment;
    if (identity.isNode(value)) {
      vsb = !!value.spaceBefore;
      vcb = value.commentBefore;
      valueComment = value.comment;
    } else {
      vsb = false;
      vcb = null;
      valueComment = null;
      if (value && typeof value === "object")
        value = doc.createNode(value);
    }
    ctx.implicitKey = false;
    if (!explicitKey && !keyComment && identity.isScalar(value))
      ctx.indentAtStart = str.length + 1;
    chompKeep = false;
    if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity.isSeq(value) && !value.flow && !value.tag && !value.anchor) {
      ctx.indent = ctx.indent.substring(2);
    }
    let valueCommentDone = false;
    const valueStr = stringify.stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
    let ws = " ";
    if (keyComment || vsb || vcb) {
      ws = vsb ? `
` : "";
      if (vcb) {
        const cs = commentString(vcb);
        ws += `
${stringifyComment.indentComment(cs, ctx.indent)}`;
      }
      if (valueStr === "" && !ctx.inFlow) {
        if (ws === `
` && valueComment)
          ws = `

`;
      } else {
        ws += `
${ctx.indent}`;
      }
    } else if (!explicitKey && identity.isCollection(value)) {
      const vs0 = valueStr[0];
      const nl0 = valueStr.indexOf(`
`);
      const hasNewline = nl0 !== -1;
      const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
      if (hasNewline || !flow) {
        let hasPropsLine = false;
        if (hasNewline && (vs0 === "&" || vs0 === "!")) {
          let sp0 = valueStr.indexOf(" ");
          if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
            sp0 = valueStr.indexOf(" ", sp0 + 1);
          }
          if (sp0 === -1 || nl0 < sp0)
            hasPropsLine = true;
        }
        if (!hasPropsLine)
          ws = `
${ctx.indent}`;
      }
    } else if (valueStr === "" || valueStr[0] === `
`) {
      ws = "";
    }
    str += ws + valueStr;
    if (ctx.inFlow) {
      if (valueCommentDone && onComment)
        onComment();
    } else if (valueComment && !valueCommentDone) {
      str += stringifyComment.lineComment(str, ctx.indent, commentString(valueComment));
    } else if (chompKeep && onChompKeep) {
      onChompKeep();
    }
    return str;
  }
  exports.stringifyPair = stringifyPair;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/log.js
var require_log = __commonJS(function(exports) {
  var node_process = __require("process");
  function debug(logLevel, ...messages) {
    if (logLevel === "debug")
      console.log(...messages);
  }
  function warn(logLevel, warning) {
    if (logLevel === "debug" || logLevel === "warn") {
      if (typeof node_process.emitWarning === "function")
        node_process.emitWarning(warning);
      else
        console.warn(warning);
    }
  }
  exports.debug = debug;
  exports.warn = warn;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/merge.js
var require_merge = __commonJS(function(exports) {
  var identity = require_identity();
  var Scalar = require_Scalar();
  var MERGE_KEY = "<<";
  var merge = {
    identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
    default: "key",
    tag: "tag:yaml.org,2002:merge",
    test: /^<<$/,
    resolve: () => Object.assign(new Scalar.Scalar(Symbol(MERGE_KEY)), {
      addToJSMap: addMergeToJSMap
    }),
    stringify: () => MERGE_KEY
  };
  var isMergeKey = (ctx, key) => (merge.identify(key) || identity.isScalar(key) && (!key.type || key.type === Scalar.Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
  function addMergeToJSMap(ctx, map, value) {
    const source = resolveAliasValue(ctx, value);
    if (identity.isSeq(source))
      for (const it of source.items)
        mergeValue(ctx, map, it);
    else if (Array.isArray(source))
      for (const it of source)
        mergeValue(ctx, map, it);
    else
      mergeValue(ctx, map, source);
  }
  function mergeValue(ctx, map, value) {
    const source = resolveAliasValue(ctx, value);
    if (!identity.isMap(source))
      throw new Error("Merge sources must be maps or map aliases");
    const srcMap = source.toJSON(null, ctx, Map);
    for (const [key, value] of srcMap) {
      if (map instanceof Map) {
        if (!map.has(key))
          map.set(key, value);
      } else if (map instanceof Set) {
        map.add(key);
      } else if (!Object.prototype.hasOwnProperty.call(map, key)) {
        Object.defineProperty(map, key, {
          value,
          writable: true,
          enumerable: true,
          configurable: true
        });
      }
    }
    return map;
  }
  function resolveAliasValue(ctx, value) {
    return ctx && identity.isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
  }
  exports.addMergeToJSMap = addMergeToJSMap;
  exports.isMergeKey = isMergeKey;
  exports.merge = merge;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/addPairToJSMap.js
var require_addPairToJSMap = __commonJS(function(exports) {
  var log = require_log();
  var merge = require_merge();
  var stringify = require_stringify();
  var identity = require_identity();
  var toJS = require_toJS();
  function addPairToJSMap(ctx, map, { key, value }) {
    if (identity.isNode(key) && key.addToJSMap)
      key.addToJSMap(ctx, map, value);
    else if (merge.isMergeKey(ctx, key))
      merge.addMergeToJSMap(ctx, map, value);
    else {
      const jsKey = toJS.toJS(key, "", ctx);
      if (map instanceof Map) {
        map.set(jsKey, toJS.toJS(value, jsKey, ctx));
      } else if (map instanceof Set) {
        map.add(jsKey);
      } else {
        const stringKey = stringifyKey(key, jsKey, ctx);
        const jsValue = toJS.toJS(value, stringKey, ctx);
        if (stringKey in map)
          Object.defineProperty(map, stringKey, {
            value: jsValue,
            writable: true,
            enumerable: true,
            configurable: true
          });
        else
          map[stringKey] = jsValue;
      }
    }
    return map;
  }
  function stringifyKey(key, jsKey, ctx) {
    if (jsKey === null)
      return "";
    if (typeof jsKey !== "object")
      return String(jsKey);
    if (identity.isNode(key) && ctx?.doc) {
      const strCtx = stringify.createStringifyContext(ctx.doc, {});
      strCtx.anchors = new Set;
      for (const node of ctx.anchors.keys())
        strCtx.anchors.add(node.anchor);
      strCtx.inFlow = true;
      strCtx.inStringifyKey = true;
      const strKey = key.toString(strCtx);
      if (!ctx.mapKeyWarned) {
        let jsonStr = JSON.stringify(strKey);
        if (jsonStr.length > 40)
          jsonStr = jsonStr.substring(0, 36) + '..."';
        log.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
        ctx.mapKeyWarned = true;
      }
      return strKey;
    }
    return JSON.stringify(jsKey);
  }
  exports.addPairToJSMap = addPairToJSMap;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/Pair.js
var require_Pair = __commonJS(function(exports) {
  var createNode = require_createNode();
  var stringifyPair = require_stringifyPair();
  var addPairToJSMap = require_addPairToJSMap();
  var identity = require_identity();
  function createPair(key, value, ctx) {
    const k = createNode.createNode(key, undefined, ctx);
    const v = createNode.createNode(value, undefined, ctx);
    return new Pair(k, v);
  }

  class Pair {
    constructor(key, value = null) {
      Object.defineProperty(this, identity.NODE_TYPE, { value: identity.PAIR });
      this.key = key;
      this.value = value;
    }
    clone(schema) {
      let { key, value } = this;
      if (identity.isNode(key))
        key = key.clone(schema);
      if (identity.isNode(value))
        value = value.clone(schema);
      return new Pair(key, value);
    }
    toJSON(_, ctx) {
      const pair = ctx?.mapAsMap ? new Map : {};
      return addPairToJSMap.addPairToJSMap(ctx, pair, this);
    }
    toString(ctx, onComment, onChompKeep) {
      return ctx?.doc ? stringifyPair.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
    }
  }
  exports.Pair = Pair;
  exports.createPair = createPair;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringifyCollection.js
var require_stringifyCollection = __commonJS(function(exports) {
  var identity = require_identity();
  var stringify = require_stringify();
  var stringifyComment = require_stringifyComment();
  function stringifyCollection(collection, ctx, options) {
    const flow = ctx.inFlow ?? collection.flow;
    const stringify = flow ? stringifyFlowCollection : stringifyBlockCollection;
    return stringify(collection, ctx, options);
  }
  function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
    const { indent, options: { commentString } } = ctx;
    const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
    let chompKeep = false;
    const lines = [];
    for (let i = 0;i < items.length; ++i) {
      const item = items[i];
      let comment = null;
      if (identity.isNode(item)) {
        if (!chompKeep && item.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
        if (item.comment)
          comment = item.comment;
      } else if (identity.isPair(item)) {
        const ik = identity.isNode(item.key) ? item.key : null;
        if (ik) {
          if (!chompKeep && ik.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
        }
      }
      chompKeep = false;
      let str = stringify.stringify(item, itemCtx, () => comment = null, () => chompKeep = true);
      if (comment)
        str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
      if (chompKeep && comment)
        chompKeep = false;
      lines.push(blockItemPrefix + str);
    }
    let str;
    if (lines.length === 0) {
      str = flowChars.start + flowChars.end;
    } else {
      str = lines[0];
      for (let i = 1;i < lines.length; ++i) {
        const line = lines[i];
        str += line ? `
${indent}${line}` : `
`;
      }
    }
    if (comment) {
      str += `
` + stringifyComment.indentComment(commentString(comment), indent);
      if (onComment)
        onComment();
    } else if (chompKeep && onChompKeep)
      onChompKeep();
    return str;
  }
  function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
    const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
    itemIndent += indentStep;
    const itemCtx = Object.assign({}, ctx, {
      indent: itemIndent,
      inFlow: true,
      type: null
    });
    let reqNewline = false;
    let linesAtValue = 0;
    const lines = [];
    for (let i = 0;i < items.length; ++i) {
      const item = items[i];
      let comment = null;
      if (identity.isNode(item)) {
        if (item.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, item.commentBefore, false);
        if (item.comment)
          comment = item.comment;
      } else if (identity.isPair(item)) {
        const ik = identity.isNode(item.key) ? item.key : null;
        if (ik) {
          if (ik.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, ik.commentBefore, false);
          if (ik.comment)
            reqNewline = true;
        }
        const iv = identity.isNode(item.value) ? item.value : null;
        if (iv) {
          if (iv.comment)
            comment = iv.comment;
          if (iv.commentBefore)
            reqNewline = true;
        } else if (item.value == null && ik?.comment) {
          comment = ik.comment;
        }
      }
      if (comment)
        reqNewline = true;
      let str = stringify.stringify(item, itemCtx, () => comment = null);
      reqNewline || (reqNewline = lines.length > linesAtValue || str.includes(`
`));
      if (i < items.length - 1) {
        str += ",";
      } else if (ctx.options.trailingComma) {
        if (ctx.options.lineWidth > 0) {
          reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
        }
        if (reqNewline) {
          str += ",";
        }
      }
      if (comment)
        str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
      lines.push(str);
      linesAtValue = lines.length;
    }
    const { start, end } = flowChars;
    if (lines.length === 0) {
      return start + end;
    } else {
      if (!reqNewline) {
        const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
        reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
      }
      if (reqNewline) {
        let str = start;
        for (const line of lines)
          str += line ? `
${indentStep}${indent}${line}` : `
`;
        return `${str}
${indent}${end}`;
      } else {
        return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
      }
    }
  }
  function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
    if (comment && chompKeep)
      comment = comment.replace(/^\n+/, "");
    if (comment) {
      const ic = stringifyComment.indentComment(commentString(comment), indent);
      lines.push(ic.trimStart());
    }
  }
  exports.stringifyCollection = stringifyCollection;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/YAMLMap.js
var require_YAMLMap = __commonJS(function(exports) {
  var stringifyCollection = require_stringifyCollection();
  var addPairToJSMap = require_addPairToJSMap();
  var Collection = require_Collection();
  var identity = require_identity();
  var Pair = require_Pair();
  var Scalar = require_Scalar();
  function findPair(items, key) {
    const k = identity.isScalar(key) ? key.value : key;
    for (const it of items) {
      if (identity.isPair(it)) {
        if (it.key === key || it.key === k)
          return it;
        if (identity.isScalar(it.key) && it.key.value === k)
          return it;
      }
    }
    return;
  }

  class YAMLMap extends Collection.Collection {
    static get tagName() {
      return "tag:yaml.org,2002:map";
    }
    constructor(schema) {
      super(identity.MAP, schema);
      this.items = [];
    }
    static from(schema, obj, ctx) {
      const { keepUndefined, replacer } = ctx;
      const map = new this(schema);
      const add = (key, value) => {
        if (typeof replacer === "function")
          value = replacer.call(obj, key, value);
        else if (Array.isArray(replacer) && !replacer.includes(key))
          return;
        if (value !== undefined || keepUndefined)
          map.items.push(Pair.createPair(key, value, ctx));
      };
      if (obj instanceof Map) {
        for (const [key, value] of obj)
          add(key, value);
      } else if (obj && typeof obj === "object") {
        for (const key of Object.keys(obj))
          add(key, obj[key]);
      }
      if (typeof schema.sortMapEntries === "function") {
        map.items.sort(schema.sortMapEntries);
      }
      return map;
    }
    add(pair, overwrite) {
      let _pair;
      if (identity.isPair(pair))
        _pair = pair;
      else if (!pair || typeof pair !== "object" || !("key" in pair)) {
        _pair = new Pair.Pair(pair, pair?.value);
      } else
        _pair = new Pair.Pair(pair.key, pair.value);
      const prev = findPair(this.items, _pair.key);
      const sortEntries = this.schema?.sortMapEntries;
      if (prev) {
        if (!overwrite)
          throw new Error(`Key ${_pair.key} already set`);
        if (identity.isScalar(prev.value) && Scalar.isScalarValue(_pair.value))
          prev.value.value = _pair.value;
        else
          prev.value = _pair.value;
      } else if (sortEntries) {
        const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
        if (i === -1)
          this.items.push(_pair);
        else
          this.items.splice(i, 0, _pair);
      } else {
        this.items.push(_pair);
      }
    }
    delete(key) {
      const it = findPair(this.items, key);
      if (!it)
        return false;
      const del = this.items.splice(this.items.indexOf(it), 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const it = findPair(this.items, key);
      const node = it?.value;
      return (!keepScalar && identity.isScalar(node) ? node.value : node) ?? undefined;
    }
    has(key) {
      return !!findPair(this.items, key);
    }
    set(key, value) {
      this.add(new Pair.Pair(key, value), true);
    }
    toJSON(_, ctx, Type) {
      const map = Type ? new Type : ctx?.mapAsMap ? new Map : {};
      if (ctx?.onCreate)
        ctx.onCreate(map);
      for (const item of this.items)
        addPairToJSMap.addPairToJSMap(ctx, map, item);
      return map;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      for (const item of this.items) {
        if (!identity.isPair(item))
          throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
      }
      if (!ctx.allNullValues && this.hasAllNullValues(false))
        ctx = Object.assign({}, ctx, { allNullValues: true });
      return stringifyCollection.stringifyCollection(this, ctx, {
        blockItemPrefix: "",
        flowChars: { start: "{", end: "}" },
        itemIndent: ctx.indent || "",
        onChompKeep,
        onComment
      });
    }
  }
  exports.YAMLMap = YAMLMap;
  exports.findPair = findPair;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/common/map.js
var require_map = __commonJS(function(exports) {
  var identity = require_identity();
  var YAMLMap = require_YAMLMap();
  var map = {
    collection: "map",
    default: true,
    nodeClass: YAMLMap.YAMLMap,
    tag: "tag:yaml.org,2002:map",
    resolve(map, onError) {
      if (!identity.isMap(map))
        onError("Expected a mapping for this tag");
      return map;
    },
    createNode: (schema, obj, ctx) => YAMLMap.YAMLMap.from(schema, obj, ctx)
  };
  exports.map = map;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/nodes/YAMLSeq.js
var require_YAMLSeq = __commonJS(function(exports) {
  var createNode = require_createNode();
  var stringifyCollection = require_stringifyCollection();
  var Collection = require_Collection();
  var identity = require_identity();
  var Scalar = require_Scalar();
  var toJS = require_toJS();

  class YAMLSeq extends Collection.Collection {
    static get tagName() {
      return "tag:yaml.org,2002:seq";
    }
    constructor(schema) {
      super(identity.SEQ, schema);
      this.items = [];
    }
    add(value) {
      this.items.push(value);
    }
    delete(key) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return false;
      const del = this.items.splice(idx, 1);
      return del.length > 0;
    }
    get(key, keepScalar) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        return;
      const it = this.items[idx];
      return !keepScalar && identity.isScalar(it) ? it.value : it;
    }
    has(key) {
      const idx = asItemIndex(key);
      return typeof idx === "number" && idx < this.items.length;
    }
    set(key, value) {
      const idx = asItemIndex(key);
      if (typeof idx !== "number")
        throw new Error(`Expected a valid index, not ${key}.`);
      const prev = this.items[idx];
      if (identity.isScalar(prev) && Scalar.isScalarValue(value))
        prev.value = value;
      else
        this.items[idx] = value;
    }
    toJSON(_, ctx) {
      const seq = [];
      if (ctx?.onCreate)
        ctx.onCreate(seq);
      let i = 0;
      for (const item of this.items)
        seq.push(toJS.toJS(item, String(i++), ctx));
      return seq;
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      return stringifyCollection.stringifyCollection(this, ctx, {
        blockItemPrefix: "- ",
        flowChars: { start: "[", end: "]" },
        itemIndent: (ctx.indent || "") + "  ",
        onChompKeep,
        onComment
      });
    }
    static from(schema, obj, ctx) {
      const { replacer } = ctx;
      const seq = new this(schema);
      if (obj && Symbol.iterator in Object(obj)) {
        let i = 0;
        for (let it of obj) {
          if (typeof replacer === "function") {
            const key = obj instanceof Set ? it : String(i++);
            it = replacer.call(obj, key, it);
          }
          seq.items.push(createNode.createNode(it, undefined, ctx));
        }
      }
      return seq;
    }
  }
  function asItemIndex(key) {
    let idx = identity.isScalar(key) ? key.value : key;
    if (idx && typeof idx === "string")
      idx = Number(idx);
    return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
  }
  exports.YAMLSeq = YAMLSeq;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/common/seq.js
var require_seq = __commonJS(function(exports) {
  var identity = require_identity();
  var YAMLSeq = require_YAMLSeq();
  var seq = {
    collection: "seq",
    default: true,
    nodeClass: YAMLSeq.YAMLSeq,
    tag: "tag:yaml.org,2002:seq",
    resolve(seq, onError) {
      if (!identity.isSeq(seq))
        onError("Expected a sequence for this tag");
      return seq;
    },
    createNode: (schema, obj, ctx) => YAMLSeq.YAMLSeq.from(schema, obj, ctx)
  };
  exports.seq = seq;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/common/string.js
var require_string = __commonJS(function(exports) {
  var stringifyString = require_stringifyString();
  var string = {
    identify: (value) => typeof value === "string",
    default: true,
    tag: "tag:yaml.org,2002:str",
    resolve: (str) => str,
    stringify(item, ctx, onComment, onChompKeep) {
      ctx = Object.assign({ actualString: true }, ctx);
      return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
    }
  };
  exports.string = string;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/common/null.js
var require_null = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var nullTag = {
    identify: (value) => value == null,
    createNode: () => new Scalar.Scalar(null),
    default: true,
    tag: "tag:yaml.org,2002:null",
    test: /^(?:~|[Nn]ull|NULL)?$/,
    resolve: () => new Scalar.Scalar(null),
    stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
  };
  exports.nullTag = nullTag;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/core/bool.js
var require_bool = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var boolTag = {
    identify: (value) => typeof value === "boolean",
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
    resolve: (str) => new Scalar.Scalar(str[0] === "t" || str[0] === "T"),
    stringify({ source, value }, ctx) {
      if (source && boolTag.test.test(source)) {
        const sv = source[0] === "t" || source[0] === "T";
        if (value === sv)
          return source;
      }
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
  };
  exports.boolTag = boolTag;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringifyNumber.js
var require_stringifyNumber = __commonJS(function(exports) {
  function stringifyNumber({ format, minFractionDigits, tag, value }) {
    if (typeof value === "bigint")
      return String(value);
    const num = typeof value === "number" ? value : Number(value);
    if (!isFinite(num))
      return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
    let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
    if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
      let i = n.indexOf(".");
      if (i < 0) {
        i = n.length;
        n += ".";
      }
      let d = minFractionDigits - (n.length - i - 1);
      while (d-- > 0)
        n += "0";
    }
    return n;
  }
  exports.stringifyNumber = stringifyNumber;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/core/float.js
var require_float = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var stringifyNumber = require_stringifyNumber();
  var floatNaN = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber.stringifyNumber
  };
  var floatExp = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
    }
  };
  var float = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
    resolve(str) {
      const node = new Scalar.Scalar(parseFloat(str));
      const dot = str.indexOf(".");
      if (dot !== -1 && str[str.length - 1] === "0")
        node.minFractionDigits = str.length - dot - 1;
      return node;
    },
    stringify: stringifyNumber.stringifyNumber
  };
  exports.float = float;
  exports.floatExp = floatExp;
  exports.floatNaN = floatNaN;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/core/int.js
var require_int = __commonJS(function(exports) {
  var stringifyNumber = require_stringifyNumber();
  var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
  var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
  function intStringify(node, radix, prefix) {
    const { value } = node;
    if (intIdentify(value) && value >= 0)
      return prefix + value.toString(radix);
    return stringifyNumber.stringifyNumber(node);
  }
  var intOct = {
    identify: (value) => intIdentify(value) && value >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^0o[0-7]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
    stringify: (node) => intStringify(node, 8, "0o")
  };
  var int = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
    stringify: stringifyNumber.stringifyNumber
  };
  var intHex = {
    identify: (value) => intIdentify(value) && value >= 0,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^0x[0-9a-fA-F]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
    stringify: (node) => intStringify(node, 16, "0x")
  };
  exports.int = int;
  exports.intHex = intHex;
  exports.intOct = intOct;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/core/schema.js
var require_schema = __commonJS(function(exports) {
  var map = require_map();
  var _null = require_null();
  var seq = require_seq();
  var string = require_string();
  var bool = require_bool();
  var float = require_float();
  var int = require_int();
  var schema = [
    map.map,
    seq.seq,
    string.string,
    _null.nullTag,
    bool.boolTag,
    int.intOct,
    int.int,
    int.intHex,
    float.floatNaN,
    float.floatExp,
    float.float
  ];
  exports.schema = schema;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/json/schema.js
var require_schema2 = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var map = require_map();
  var seq = require_seq();
  function intIdentify(value) {
    return typeof value === "bigint" || Number.isInteger(value);
  }
  var stringifyJSON = ({ value }) => JSON.stringify(value);
  var jsonScalars = [
    {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify: stringifyJSON
    },
    {
      identify: (value) => value == null,
      createNode: () => new Scalar.Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^null$/,
      resolve: () => null,
      stringify: stringifyJSON
    },
    {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^true$|^false$/,
      resolve: (str) => str === "true",
      stringify: stringifyJSON
    },
    {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^-?(?:0|[1-9][0-9]*)$/,
      resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
      stringify: ({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value)
    },
    {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
      resolve: (str) => parseFloat(str),
      stringify: stringifyJSON
    }
  ];
  var jsonError = {
    default: true,
    tag: "",
    test: /^/,
    resolve(str, onError) {
      onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
      return str;
    }
  };
  var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
  exports.schema = schema;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/binary.js
var require_binary = __commonJS(function(exports) {
  var node_buffer = __require("buffer");
  var Scalar = require_Scalar();
  var stringifyString = require_stringifyString();
  var binary = {
    identify: (value) => value instanceof Uint8Array,
    default: false,
    tag: "tag:yaml.org,2002:binary",
    resolve(src, onError) {
      if (typeof node_buffer.Buffer === "function") {
        return node_buffer.Buffer.from(src, "base64");
      } else if (typeof atob === "function") {
        const str = atob(src.replace(/[\n\r]/g, ""));
        const buffer = new Uint8Array(str.length);
        for (let i = 0;i < str.length; ++i)
          buffer[i] = str.charCodeAt(i);
        return buffer;
      } else {
        onError("This environment does not support reading binary tags; either Buffer or atob is required");
        return src;
      }
    },
    stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
      if (!value)
        return "";
      const buf = value;
      let str;
      if (typeof node_buffer.Buffer === "function") {
        str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
      } else if (typeof btoa === "function") {
        let s = "";
        for (let i = 0;i < buf.length; ++i)
          s += String.fromCharCode(buf[i]);
        str = btoa(s);
      } else {
        throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
      }
      type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
      if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
        const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
        const n = Math.ceil(str.length / lineWidth);
        const lines = new Array(n);
        for (let i = 0, o = 0;i < n; ++i, o += lineWidth) {
          lines[i] = str.substr(o, lineWidth);
        }
        str = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? `
` : " ");
      }
      return stringifyString.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
    }
  };
  exports.binary = binary;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/pairs.js
var require_pairs = __commonJS(function(exports) {
  var identity = require_identity();
  var Pair = require_Pair();
  var Scalar = require_Scalar();
  var YAMLSeq = require_YAMLSeq();
  function resolvePairs(seq, onError) {
    if (identity.isSeq(seq)) {
      for (let i = 0;i < seq.items.length; ++i) {
        let item = seq.items[i];
        if (identity.isPair(item))
          continue;
        else if (identity.isMap(item)) {
          if (item.items.length > 1)
            onError("Each pair must have its own sequence indicator");
          const pair = item.items[0] || new Pair.Pair(new Scalar.Scalar(null));
          if (item.commentBefore)
            pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
          if (item.comment) {
            const cn = pair.value ?? pair.key;
            cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
          }
          item = pair;
        }
        seq.items[i] = identity.isPair(item) ? item : new Pair.Pair(item);
      }
    } else
      onError("Expected a sequence for this tag");
    return seq;
  }
  function createPairs(schema, iterable, ctx) {
    const { replacer } = ctx;
    const pairs = new YAMLSeq.YAMLSeq(schema);
    pairs.tag = "tag:yaml.org,2002:pairs";
    let i = 0;
    if (iterable && Symbol.iterator in Object(iterable))
      for (let it of iterable) {
        if (typeof replacer === "function")
          it = replacer.call(iterable, String(i++), it);
        let key, value;
        if (Array.isArray(it)) {
          if (it.length === 2) {
            key = it[0];
            value = it[1];
          } else
            throw new TypeError(`Expected [key, value] tuple: ${it}`);
        } else if (it && it instanceof Object) {
          const keys = Object.keys(it);
          if (keys.length === 1) {
            key = keys[0];
            value = it[key];
          } else {
            throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
          }
        } else {
          key = it;
        }
        pairs.items.push(Pair.createPair(key, value, ctx));
      }
    return pairs;
  }
  var pairs = {
    collection: "seq",
    default: false,
    tag: "tag:yaml.org,2002:pairs",
    resolve: resolvePairs,
    createNode: createPairs
  };
  exports.createPairs = createPairs;
  exports.pairs = pairs;
  exports.resolvePairs = resolvePairs;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/omap.js
var require_omap = __commonJS(function(exports) {
  var identity = require_identity();
  var toJS = require_toJS();
  var YAMLMap = require_YAMLMap();
  var YAMLSeq = require_YAMLSeq();
  var pairs = require_pairs();

  class YAMLOMap extends YAMLSeq.YAMLSeq {
    constructor() {
      super();
      this.add = YAMLMap.YAMLMap.prototype.add.bind(this);
      this.delete = YAMLMap.YAMLMap.prototype.delete.bind(this);
      this.get = YAMLMap.YAMLMap.prototype.get.bind(this);
      this.has = YAMLMap.YAMLMap.prototype.has.bind(this);
      this.set = YAMLMap.YAMLMap.prototype.set.bind(this);
      this.tag = YAMLOMap.tag;
    }
    toJSON(_, ctx) {
      if (!ctx)
        return super.toJSON(_);
      const map = new Map;
      if (ctx?.onCreate)
        ctx.onCreate(map);
      for (const pair of this.items) {
        let key, value;
        if (identity.isPair(pair)) {
          key = toJS.toJS(pair.key, "", ctx);
          value = toJS.toJS(pair.value, key, ctx);
        } else {
          key = toJS.toJS(pair, "", ctx);
        }
        if (map.has(key))
          throw new Error("Ordered maps must not include duplicate keys");
        map.set(key, value);
      }
      return map;
    }
    static from(schema, iterable, ctx) {
      const pairs$1 = pairs.createPairs(schema, iterable, ctx);
      const omap = new this;
      omap.items = pairs$1.items;
      return omap;
    }
  }
  YAMLOMap.tag = "tag:yaml.org,2002:omap";
  var omap = {
    collection: "seq",
    identify: (value) => value instanceof Map,
    nodeClass: YAMLOMap,
    default: false,
    tag: "tag:yaml.org,2002:omap",
    resolve(seq, onError) {
      const pairs$1 = pairs.resolvePairs(seq, onError);
      const seenKeys = [];
      for (const { key } of pairs$1.items) {
        if (identity.isScalar(key)) {
          if (seenKeys.includes(key.value)) {
            onError(`Ordered maps must not include duplicate keys: ${key.value}`);
          } else {
            seenKeys.push(key.value);
          }
        }
      }
      return Object.assign(new YAMLOMap, pairs$1);
    },
    createNode: (schema, iterable, ctx) => YAMLOMap.from(schema, iterable, ctx)
  };
  exports.YAMLOMap = YAMLOMap;
  exports.omap = omap;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/bool.js
var require_bool2 = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  function boolStringify({ value, source }, ctx) {
    const boolObj = value ? trueTag : falseTag;
    if (source && boolObj.test.test(source))
      return source;
    return value ? ctx.options.trueStr : ctx.options.falseStr;
  }
  var trueTag = {
    identify: (value) => value === true,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
    resolve: () => new Scalar.Scalar(true),
    stringify: boolStringify
  };
  var falseTag = {
    identify: (value) => value === false,
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
    resolve: () => new Scalar.Scalar(false),
    stringify: boolStringify
  };
  exports.falseTag = falseTag;
  exports.trueTag = trueTag;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/float.js
var require_float2 = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var stringifyNumber = require_stringifyNumber();
  var floatNaN = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
    resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
    stringify: stringifyNumber.stringifyNumber
  };
  var floatExp = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "EXP",
    test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
    resolve: (str) => parseFloat(str.replace(/_/g, "")),
    stringify(node) {
      const num = Number(node.value);
      return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
    }
  };
  var float = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
    resolve(str) {
      const node = new Scalar.Scalar(parseFloat(str.replace(/_/g, "")));
      const dot = str.indexOf(".");
      if (dot !== -1) {
        const f = str.substring(dot + 1).replace(/_/g, "");
        if (f[f.length - 1] === "0")
          node.minFractionDigits = f.length;
      }
      return node;
    },
    stringify: stringifyNumber.stringifyNumber
  };
  exports.float = float;
  exports.floatExp = floatExp;
  exports.floatNaN = floatNaN;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/int.js
var require_int2 = __commonJS(function(exports) {
  var stringifyNumber = require_stringifyNumber();
  var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
  function intResolve(str, offset, radix, { intAsBigInt }) {
    const sign = str[0];
    if (sign === "-" || sign === "+")
      offset += 1;
    str = str.substring(offset).replace(/_/g, "");
    if (intAsBigInt) {
      switch (radix) {
        case 2:
          str = `0b${str}`;
          break;
        case 8:
          str = `0o${str}`;
          break;
        case 16:
          str = `0x${str}`;
          break;
      }
      const n = BigInt(str);
      return sign === "-" ? BigInt(-1) * n : n;
    }
    const n = parseInt(str, radix);
    return sign === "-" ? -1 * n : n;
  }
  function intStringify(node, radix, prefix) {
    const { value } = node;
    if (intIdentify(value)) {
      const str = value.toString(radix);
      return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
    }
    return stringifyNumber.stringifyNumber(node);
  }
  var intBin = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "BIN",
    test: /^[-+]?0b[0-1_]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 2, opt),
    stringify: (node) => intStringify(node, 2, "0b")
  };
  var intOct = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "OCT",
    test: /^[-+]?0[0-7_]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 1, 8, opt),
    stringify: (node) => intStringify(node, 8, "0")
  };
  var int = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^[-+]?[0-9][0-9_]*$/,
    resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
    stringify: stringifyNumber.stringifyNumber
  };
  var intHex = {
    identify: intIdentify,
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "HEX",
    test: /^[-+]?0x[0-9a-fA-F_]+$/,
    resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
    stringify: (node) => intStringify(node, 16, "0x")
  };
  exports.int = int;
  exports.intBin = intBin;
  exports.intHex = intHex;
  exports.intOct = intOct;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/set.js
var require_set = __commonJS(function(exports) {
  var identity = require_identity();
  var Pair = require_Pair();
  var YAMLMap = require_YAMLMap();

  class YAMLSet extends YAMLMap.YAMLMap {
    constructor(schema) {
      super(schema);
      this.tag = YAMLSet.tag;
    }
    add(key) {
      let pair;
      if (identity.isPair(key))
        pair = key;
      else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
        pair = new Pair.Pair(key.key, null);
      else
        pair = new Pair.Pair(key, null);
      const prev = YAMLMap.findPair(this.items, pair.key);
      if (!prev)
        this.items.push(pair);
    }
    get(key, keepPair) {
      const pair = YAMLMap.findPair(this.items, key);
      return !keepPair && identity.isPair(pair) ? identity.isScalar(pair.key) ? pair.key.value : pair.key : pair;
    }
    set(key, value) {
      if (typeof value !== "boolean")
        throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
      const prev = YAMLMap.findPair(this.items, key);
      if (prev && !value) {
        this.items.splice(this.items.indexOf(prev), 1);
      } else if (!prev && value) {
        this.items.push(new Pair.Pair(key));
      }
    }
    toJSON(_, ctx) {
      return super.toJSON(_, ctx, Set);
    }
    toString(ctx, onComment, onChompKeep) {
      if (!ctx)
        return JSON.stringify(this);
      if (this.hasAllNullValues(true))
        return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
      else
        throw new Error("Set items must all have null values");
    }
    static from(schema, iterable, ctx) {
      const { replacer } = ctx;
      const set = new this(schema);
      if (iterable && Symbol.iterator in Object(iterable))
        for (let value of iterable) {
          if (typeof replacer === "function")
            value = replacer.call(iterable, value, value);
          set.items.push(Pair.createPair(value, null, ctx));
        }
      return set;
    }
  }
  YAMLSet.tag = "tag:yaml.org,2002:set";
  var set = {
    collection: "map",
    identify: (value) => value instanceof Set,
    nodeClass: YAMLSet,
    default: false,
    tag: "tag:yaml.org,2002:set",
    createNode: (schema, iterable, ctx) => YAMLSet.from(schema, iterable, ctx),
    resolve(map, onError) {
      if (identity.isMap(map)) {
        if (map.hasAllNullValues(true))
          return Object.assign(new YAMLSet, map);
        else
          onError("Set items must all have null values");
      } else
        onError("Expected a mapping for this tag");
      return map;
    }
  };
  exports.YAMLSet = YAMLSet;
  exports.set = set;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/timestamp.js
var require_timestamp = __commonJS(function(exports) {
  var stringifyNumber = require_stringifyNumber();
  function parseSexagesimal(str, asBigInt) {
    const sign = str[0];
    const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
    const num = (n) => asBigInt ? BigInt(n) : Number(n);
    const res = parts.replace(/_/g, "").split(":").reduce((res, p) => res * num(60) + num(p), num(0));
    return sign === "-" ? num(-1) * res : res;
  }
  function stringifySexagesimal(node) {
    let { value } = node;
    let num = (n) => n;
    if (typeof value === "bigint")
      num = (n) => BigInt(n);
    else if (isNaN(value) || !isFinite(value))
      return stringifyNumber.stringifyNumber(node);
    let sign = "";
    if (value < 0) {
      sign = "-";
      value *= num(-1);
    }
    const _60 = num(60);
    const parts = [value % _60];
    if (value < 60) {
      parts.unshift(0);
    } else {
      value = (value - parts[0]) / _60;
      parts.unshift(value % _60);
      if (value >= 60) {
        value = (value - parts[0]) / _60;
        parts.unshift(value);
      }
    }
    return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
  }
  var intTime = {
    identify: (value) => typeof value === "bigint" || Number.isInteger(value),
    default: true,
    tag: "tag:yaml.org,2002:int",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
    resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
    stringify: stringifySexagesimal
  };
  var floatTime = {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    format: "TIME",
    test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
    resolve: (str) => parseSexagesimal(str, false),
    stringify: stringifySexagesimal
  };
  var timestamp = {
    identify: (value) => value instanceof Date,
    default: true,
    tag: "tag:yaml.org,2002:timestamp",
    test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})" + "(?:" + "(?:t|T|[ \\t]+)" + "([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)" + "(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?" + ")?$"),
    resolve(str) {
      const match = str.match(timestamp.test);
      if (!match)
        throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
      const [, year, month, day, hour, minute, second] = match.map(Number);
      const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
      let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
      const tz = match[8];
      if (tz && tz !== "Z") {
        let d = parseSexagesimal(tz, false);
        if (Math.abs(d) < 30)
          d *= 60;
        date -= 60000 * d;
      }
      return new Date(date);
    },
    stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
  };
  exports.floatTime = floatTime;
  exports.intTime = intTime;
  exports.timestamp = timestamp;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/yaml-1.1/schema.js
var require_schema3 = __commonJS(function(exports) {
  var map = require_map();
  var _null = require_null();
  var seq = require_seq();
  var string = require_string();
  var binary = require_binary();
  var bool = require_bool2();
  var float = require_float2();
  var int = require_int2();
  var merge = require_merge();
  var omap = require_omap();
  var pairs = require_pairs();
  var set = require_set();
  var timestamp = require_timestamp();
  var schema = [
    map.map,
    seq.seq,
    string.string,
    _null.nullTag,
    bool.trueTag,
    bool.falseTag,
    int.intBin,
    int.intOct,
    int.int,
    int.intHex,
    float.floatNaN,
    float.floatExp,
    float.float,
    binary.binary,
    merge.merge,
    omap.omap,
    pairs.pairs,
    set.set,
    timestamp.intTime,
    timestamp.floatTime,
    timestamp.timestamp
  ];
  exports.schema = schema;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/tags.js
var require_tags = __commonJS(function(exports) {
  var map = require_map();
  var _null = require_null();
  var seq = require_seq();
  var string = require_string();
  var bool = require_bool();
  var float = require_float();
  var int = require_int();
  var schema = require_schema();
  var schema$1 = require_schema2();
  var binary = require_binary();
  var merge = require_merge();
  var omap = require_omap();
  var pairs = require_pairs();
  var schema$2 = require_schema3();
  var set = require_set();
  var timestamp = require_timestamp();
  var schemas = new Map([
    ["core", schema.schema],
    ["failsafe", [map.map, seq.seq, string.string]],
    ["json", schema$1.schema],
    ["yaml11", schema$2.schema],
    ["yaml-1.1", schema$2.schema]
  ]);
  var tagsByName = {
    binary: binary.binary,
    bool: bool.boolTag,
    float: float.float,
    floatExp: float.floatExp,
    floatNaN: float.floatNaN,
    floatTime: timestamp.floatTime,
    int: int.int,
    intHex: int.intHex,
    intOct: int.intOct,
    intTime: timestamp.intTime,
    map: map.map,
    merge: merge.merge,
    null: _null.nullTag,
    omap: omap.omap,
    pairs: pairs.pairs,
    seq: seq.seq,
    set: set.set,
    timestamp: timestamp.timestamp
  };
  var coreKnownTags = {
    "tag:yaml.org,2002:binary": binary.binary,
    "tag:yaml.org,2002:merge": merge.merge,
    "tag:yaml.org,2002:omap": omap.omap,
    "tag:yaml.org,2002:pairs": pairs.pairs,
    "tag:yaml.org,2002:set": set.set,
    "tag:yaml.org,2002:timestamp": timestamp.timestamp
  };
  function getTags(customTags, schemaName, addMergeTag) {
    const schemaTags = schemas.get(schemaName);
    if (schemaTags && !customTags) {
      return addMergeTag && !schemaTags.includes(merge.merge) ? schemaTags.concat(merge.merge) : schemaTags.slice();
    }
    let tags = schemaTags;
    if (!tags) {
      if (Array.isArray(customTags))
        tags = [];
      else {
        const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
      }
    }
    if (Array.isArray(customTags)) {
      for (const tag of customTags)
        tags = tags.concat(tag);
    } else if (typeof customTags === "function") {
      tags = customTags(tags.slice());
    }
    if (addMergeTag)
      tags = tags.concat(merge.merge);
    return tags.reduce((tags, tag) => {
      const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
      if (!tagObj) {
        const tagName = JSON.stringify(tag);
        const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
        throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
      }
      if (!tags.includes(tagObj))
        tags.push(tagObj);
      return tags;
    }, []);
  }
  exports.coreKnownTags = coreKnownTags;
  exports.getTags = getTags;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/schema/Schema.js
var require_Schema = __commonJS(function(exports) {
  var identity = require_identity();
  var map = require_map();
  var seq = require_seq();
  var string = require_string();
  var tags = require_tags();
  var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;

  class Schema {
    constructor({ compat, customTags, merge, resolveKnownTags, schema, sortMapEntries, toStringDefaults }) {
      this.compat = Array.isArray(compat) ? tags.getTags(compat, "compat") : compat ? tags.getTags(null, compat) : null;
      this.name = typeof schema === "string" && schema || "core";
      this.knownTags = resolveKnownTags ? tags.coreKnownTags : {};
      this.tags = tags.getTags(customTags, this.name, merge);
      this.toStringOptions = toStringDefaults ?? null;
      Object.defineProperty(this, identity.MAP, { value: map.map });
      Object.defineProperty(this, identity.SCALAR, { value: string.string });
      Object.defineProperty(this, identity.SEQ, { value: seq.seq });
      this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
    }
    clone() {
      const copy = Object.create(Schema.prototype, Object.getOwnPropertyDescriptors(this));
      copy.tags = this.tags.slice();
      return copy;
    }
  }
  exports.Schema = Schema;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/stringify/stringifyDocument.js
var require_stringifyDocument = __commonJS(function(exports) {
  var identity = require_identity();
  var stringify = require_stringify();
  var stringifyComment = require_stringifyComment();
  function stringifyDocument(doc, options) {
    const lines = [];
    let hasDirectives = options.directives === true;
    if (options.directives !== false && doc.directives) {
      const dir = doc.directives.toString(doc);
      if (dir) {
        lines.push(dir);
        hasDirectives = true;
      } else if (doc.directives.docStart)
        hasDirectives = true;
    }
    if (hasDirectives)
      lines.push("---");
    const ctx = stringify.createStringifyContext(doc, options);
    const { commentString } = ctx.options;
    if (doc.commentBefore) {
      if (lines.length !== 1)
        lines.unshift("");
      const cs = commentString(doc.commentBefore);
      lines.unshift(stringifyComment.indentComment(cs, ""));
    }
    let chompKeep = false;
    let contentComment = null;
    if (doc.contents) {
      if (identity.isNode(doc.contents)) {
        if (doc.contents.spaceBefore && hasDirectives)
          lines.push("");
        if (doc.contents.commentBefore) {
          const cs = commentString(doc.contents.commentBefore);
          lines.push(stringifyComment.indentComment(cs, ""));
        }
        ctx.forceBlockIndent = !!doc.comment;
        contentComment = doc.contents.comment;
      }
      const onChompKeep = contentComment ? undefined : () => chompKeep = true;
      let body = stringify.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
      if (contentComment)
        body += stringifyComment.lineComment(body, "", commentString(contentComment));
      if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
        lines[lines.length - 1] = `--- ${body}`;
      } else
        lines.push(body);
    } else {
      lines.push(stringify.stringify(doc.contents, ctx));
    }
    if (doc.directives?.docEnd) {
      if (doc.comment) {
        const cs = commentString(doc.comment);
        if (cs.includes(`
`)) {
          lines.push("...");
          lines.push(stringifyComment.indentComment(cs, ""));
        } else {
          lines.push(`... ${cs}`);
        }
      } else {
        lines.push("...");
      }
    } else {
      let dc = doc.comment;
      if (dc && chompKeep)
        dc = dc.replace(/^\n+/, "");
      if (dc) {
        if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
          lines.push("");
        lines.push(stringifyComment.indentComment(commentString(dc), ""));
      }
    }
    return lines.join(`
`) + `
`;
  }
  exports.stringifyDocument = stringifyDocument;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/doc/Document.js
var require_Document = __commonJS(function(exports) {
  var Alias = require_Alias();
  var Collection = require_Collection();
  var identity = require_identity();
  var Pair = require_Pair();
  var toJS = require_toJS();
  var Schema = require_Schema();
  var stringifyDocument = require_stringifyDocument();
  var anchors = require_anchors();
  var applyReviver = require_applyReviver();
  var createNode = require_createNode();
  var directives = require_directives();

  class Document {
    constructor(value, replacer, options) {
      this.commentBefore = null;
      this.comment = null;
      this.errors = [];
      this.warnings = [];
      Object.defineProperty(this, identity.NODE_TYPE, { value: identity.DOC });
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === undefined && replacer) {
        options = replacer;
        replacer = undefined;
      }
      const opt = Object.assign({
        intAsBigInt: false,
        keepSourceTokens: false,
        logLevel: "warn",
        prettyErrors: true,
        strict: true,
        stringKeys: false,
        uniqueKeys: true,
        version: "1.2"
      }, options);
      this.options = opt;
      let { version } = opt;
      if (options?._directives) {
        this.directives = options._directives.atDocument();
        if (this.directives.yaml.explicit)
          version = this.directives.yaml.version;
      } else
        this.directives = new directives.Directives({ version });
      this.setSchema(version, options);
      this.contents = value === undefined ? null : this.createNode(value, _replacer, options);
    }
    clone() {
      const copy = Object.create(Document.prototype, {
        [identity.NODE_TYPE]: { value: identity.DOC }
      });
      copy.commentBefore = this.commentBefore;
      copy.comment = this.comment;
      copy.errors = this.errors.slice();
      copy.warnings = this.warnings.slice();
      copy.options = Object.assign({}, this.options);
      if (this.directives)
        copy.directives = this.directives.clone();
      copy.schema = this.schema.clone();
      copy.contents = identity.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
      if (this.range)
        copy.range = this.range.slice();
      return copy;
    }
    add(value) {
      if (assertCollection(this.contents))
        this.contents.add(value);
    }
    addIn(path, value) {
      if (assertCollection(this.contents))
        this.contents.addIn(path, value);
    }
    createAlias(node, name) {
      if (!node.anchor) {
        const prev = anchors.anchorNames(this);
        node.anchor = !name || prev.has(name) ? anchors.findNewAnchor(name || "a", prev) : name;
      }
      return new Alias.Alias(node.anchor);
    }
    createNode(value, replacer, options) {
      let _replacer = undefined;
      if (typeof replacer === "function") {
        value = replacer.call({ "": value }, "", value);
        _replacer = replacer;
      } else if (Array.isArray(replacer)) {
        const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
        const asStr = replacer.filter(keyToStr).map(String);
        if (asStr.length > 0)
          replacer = replacer.concat(asStr);
        _replacer = replacer;
      } else if (options === undefined && replacer) {
        options = replacer;
        replacer = undefined;
      }
      const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
      const { onAnchor, setAnchors, sourceObjects } = anchors.createNodeAnchors(this, anchorPrefix || "a");
      const ctx = {
        aliasDuplicateObjects: aliasDuplicateObjects ?? true,
        keepUndefined: keepUndefined ?? false,
        onAnchor,
        onTagObj,
        replacer: _replacer,
        schema: this.schema,
        sourceObjects
      };
      const node = createNode.createNode(value, tag, ctx);
      if (flow && identity.isCollection(node))
        node.flow = true;
      setAnchors();
      return node;
    }
    createPair(key, value, options = {}) {
      const k = this.createNode(key, null, options);
      const v = this.createNode(value, null, options);
      return new Pair.Pair(k, v);
    }
    delete(key) {
      return assertCollection(this.contents) ? this.contents.delete(key) : false;
    }
    deleteIn(path) {
      if (Collection.isEmptyPath(path)) {
        if (this.contents == null)
          return false;
        this.contents = null;
        return true;
      }
      return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
    }
    get(key, keepScalar) {
      return identity.isCollection(this.contents) ? this.contents.get(key, keepScalar) : undefined;
    }
    getIn(path, keepScalar) {
      if (Collection.isEmptyPath(path))
        return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
      return identity.isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : undefined;
    }
    has(key) {
      return identity.isCollection(this.contents) ? this.contents.has(key) : false;
    }
    hasIn(path) {
      if (Collection.isEmptyPath(path))
        return this.contents !== undefined;
      return identity.isCollection(this.contents) ? this.contents.hasIn(path) : false;
    }
    set(key, value) {
      if (this.contents == null) {
        this.contents = Collection.collectionFromPath(this.schema, [key], value);
      } else if (assertCollection(this.contents)) {
        this.contents.set(key, value);
      }
    }
    setIn(path, value) {
      if (Collection.isEmptyPath(path)) {
        this.contents = value;
      } else if (this.contents == null) {
        this.contents = Collection.collectionFromPath(this.schema, Array.from(path), value);
      } else if (assertCollection(this.contents)) {
        this.contents.setIn(path, value);
      }
    }
    setSchema(version, options = {}) {
      if (typeof version === "number")
        version = String(version);
      let opt;
      switch (version) {
        case "1.1":
          if (this.directives)
            this.directives.yaml.version = "1.1";
          else
            this.directives = new directives.Directives({ version: "1.1" });
          opt = { resolveKnownTags: false, schema: "yaml-1.1" };
          break;
        case "1.2":
        case "next":
          if (this.directives)
            this.directives.yaml.version = version;
          else
            this.directives = new directives.Directives({ version });
          opt = { resolveKnownTags: true, schema: "core" };
          break;
        case null:
          if (this.directives)
            delete this.directives;
          opt = null;
          break;
        default: {
          const sv = JSON.stringify(version);
          throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
        }
      }
      if (options.schema instanceof Object)
        this.schema = options.schema;
      else if (opt)
        this.schema = new Schema.Schema(Object.assign(opt, options));
      else
        throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
    }
    toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
      const ctx = {
        anchors: new Map,
        doc: this,
        keep: !json,
        mapAsMap: mapAsMap === true,
        mapKeyWarned: false,
        maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
      };
      const res = toJS.toJS(this.contents, jsonArg ?? "", ctx);
      if (typeof onAnchor === "function")
        for (const { count, res } of ctx.anchors.values())
          onAnchor(res, count);
      return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
    }
    toJSON(jsonArg, onAnchor) {
      return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
    }
    toString(options = {}) {
      if (this.errors.length > 0)
        throw new Error("Document with errors cannot be stringified");
      if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
        const s = JSON.stringify(options.indent);
        throw new Error(`"indent" option must be a positive integer, not ${s}`);
      }
      return stringifyDocument.stringifyDocument(this, options);
    }
  }
  function assertCollection(contents) {
    if (identity.isCollection(contents))
      return true;
    throw new Error("Expected a YAML collection as document contents");
  }
  exports.Document = Document;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/errors.js
var require_errors = __commonJS(function(exports) {
  class YAMLError extends Error {
    constructor(name, pos, code, message) {
      super();
      this.name = name;
      this.code = code;
      this.message = message;
      this.pos = pos;
    }
  }

  class YAMLParseError extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLParseError", pos, code, message);
    }
  }

  class YAMLWarning extends YAMLError {
    constructor(pos, code, message) {
      super("YAMLWarning", pos, code, message);
    }
  }
  var prettifyError = (src, lc) => (error) => {
    if (error.pos[0] === -1)
      return;
    error.linePos = error.pos.map((pos) => lc.linePos(pos));
    const { line, col } = error.linePos[0];
    error.message += ` at line ${line}, column ${col}`;
    let ci = col - 1;
    let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
    if (ci >= 60 && lineStr.length > 80) {
      const trimStart = Math.min(ci - 39, lineStr.length - 79);
      lineStr = "…" + lineStr.substring(trimStart);
      ci -= trimStart - 1;
    }
    if (lineStr.length > 80)
      lineStr = lineStr.substring(0, 79) + "…";
    if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
      let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
      if (prev.length > 80)
        prev = prev.substring(0, 79) + `…
`;
      lineStr = prev + lineStr;
    }
    if (/[^ ]/.test(lineStr)) {
      let count = 1;
      const end = error.linePos[1];
      if (end?.line === line && end.col > col) {
        count = Math.max(1, Math.min(end.col - col, 80 - ci));
      }
      const pointer = " ".repeat(ci) + "^".repeat(count);
      error.message += `:

${lineStr}
${pointer}
`;
    }
  };
  exports.YAMLError = YAMLError;
  exports.YAMLParseError = YAMLParseError;
  exports.YAMLWarning = YAMLWarning;
  exports.prettifyError = prettifyError;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-props.js
var require_resolve_props = __commonJS(function(exports) {
  function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
    let spaceBefore = false;
    let atNewline = startOnNewline;
    let hasSpace = startOnNewline;
    let comment = "";
    let commentSep = "";
    let hasNewline = false;
    let reqSpace = false;
    let tab = null;
    let anchor = null;
    let tag = null;
    let newlineAfterProp = null;
    let comma = null;
    let found = null;
    let start = null;
    for (const token of tokens) {
      if (reqSpace) {
        if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
          onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
        reqSpace = false;
      }
      if (tab) {
        if (atNewline && token.type !== "comment" && token.type !== "newline") {
          onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
        }
        tab = null;
      }
      switch (token.type) {
        case "space":
          if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("\t")) {
            tab = token;
          }
          hasSpace = true;
          break;
        case "comment": {
          if (!hasSpace)
            onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
          const cb = token.source.substring(1) || " ";
          if (!comment)
            comment = cb;
          else
            comment += commentSep + cb;
          commentSep = "";
          atNewline = false;
          break;
        }
        case "newline":
          if (atNewline) {
            if (comment)
              comment += token.source;
            else if (!found || indicator !== "seq-item-ind")
              spaceBefore = true;
          } else
            commentSep += token.source;
          atNewline = true;
          hasNewline = true;
          if (anchor || tag)
            newlineAfterProp = token;
          hasSpace = true;
          break;
        case "anchor":
          if (anchor)
            onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
          if (token.source.endsWith(":"))
            onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
          anchor = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        case "tag": {
          if (tag)
            onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
          tag = token;
          start ?? (start = token.offset);
          atNewline = false;
          hasSpace = false;
          reqSpace = true;
          break;
        }
        case indicator:
          if (anchor || tag)
            onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
          if (found)
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
          found = token;
          atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
          hasSpace = false;
          break;
        case "comma":
          if (flow) {
            if (comma)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
            comma = token;
            atNewline = false;
            hasSpace = false;
            break;
          }
        default:
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
          atNewline = false;
          hasSpace = false;
      }
    }
    const last = tokens[tokens.length - 1];
    const end = last ? last.offset + last.source.length : offset;
    if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
      onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
    }
    if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
      onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
    return {
      comma,
      found,
      spaceBefore,
      comment,
      hasNewline,
      anchor,
      tag,
      newlineAfterProp,
      end,
      start: start ?? end
    };
  }
  exports.resolveProps = resolveProps;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/util-contains-newline.js
var require_util_contains_newline = __commonJS(function(exports) {
  function containsNewline(key) {
    if (!key)
      return null;
    switch (key.type) {
      case "alias":
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        if (key.source.includes(`
`))
          return true;
        if (key.end) {
          for (const st of key.end)
            if (st.type === "newline")
              return true;
        }
        return false;
      case "flow-collection":
        for (const it of key.items) {
          for (const st of it.start)
            if (st.type === "newline")
              return true;
          if (it.sep) {
            for (const st of it.sep)
              if (st.type === "newline")
                return true;
          }
          if (containsNewline(it.key) || containsNewline(it.value))
            return true;
        }
        return false;
      default:
        return true;
    }
  }
  exports.containsNewline = containsNewline;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/util-flow-indent-check.js
var require_util_flow_indent_check = __commonJS(function(exports) {
  var utilContainsNewline = require_util_contains_newline();
  function flowIndentCheck(indent, fc, onError) {
    if (fc?.type === "flow-collection") {
      const end = fc.end[0];
      if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline.containsNewline(fc)) {
        const msg = "Flow end indicator should be more indented than parent";
        onError(end, "BAD_INDENT", msg, true);
      }
    }
  }
  exports.flowIndentCheck = flowIndentCheck;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/util-map-includes.js
var require_util_map_includes = __commonJS(function(exports) {
  var identity = require_identity();
  function mapIncludes(ctx, items, search) {
    const { uniqueKeys } = ctx.options;
    if (uniqueKeys === false)
      return false;
    const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
    return items.some((pair) => isEqual(pair.key, search));
  }
  exports.mapIncludes = mapIncludes;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-block-map.js
var require_resolve_block_map = __commonJS(function(exports) {
  var Pair = require_Pair();
  var YAMLMap = require_YAMLMap();
  var resolveProps = require_resolve_props();
  var utilContainsNewline = require_util_contains_newline();
  var utilFlowIndentCheck = require_util_flow_indent_check();
  var utilMapIncludes = require_util_map_includes();
  var startColMsg = "All mapping items must start at the same column";
  function resolveBlockMap({ composeNode, composeEmptyNode }, ctx, bm, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLMap.YAMLMap;
    const map = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    let offset = bm.offset;
    let commentEnd = null;
    for (const collItem of bm.items) {
      const { start, key, sep, value } = collItem;
      const keyProps = resolveProps.resolveProps(start, {
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: bm.indent,
        startOnNewline: true
      });
      const implicitKey = !keyProps.found;
      if (implicitKey) {
        if (key) {
          if (key.type === "block-seq")
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
          else if ("indent" in key && key.indent !== bm.indent)
            onError(offset, "BAD_INDENT", startColMsg);
        }
        if (!keyProps.anchor && !keyProps.tag && !sep) {
          commentEnd = keyProps.end;
          if (keyProps.comment) {
            if (map.comment)
              map.comment += `
` + keyProps.comment;
            else
              map.comment = keyProps.comment;
          }
          continue;
        }
        if (keyProps.newlineAfterProp || utilContainsNewline.containsNewline(key)) {
          onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
        }
      } else if (keyProps.found?.indent !== bm.indent) {
        onError(offset, "BAD_INDENT", startColMsg);
      }
      ctx.atKey = true;
      const keyStart = keyProps.end;
      const keyNode = key ? composeNode(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
      if (ctx.schema.compat)
        utilFlowIndentCheck.flowIndentCheck(bm.indent, key, onError);
      ctx.atKey = false;
      if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
        onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
      const valueProps = resolveProps.resolveProps(sep ?? [], {
        indicator: "map-value-ind",
        next: value,
        offset: keyNode.range[2],
        onError,
        parentIndent: bm.indent,
        startOnNewline: !key || key.type === "block-scalar"
      });
      offset = valueProps.end;
      if (valueProps.found) {
        if (implicitKey) {
          if (value?.type === "block-map" && !valueProps.hasNewline)
            onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
          if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
            onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
        }
        const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep, null, valueProps, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bm.indent, value, onError);
        offset = valueNode.range[2];
        const pair = new Pair.Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map.items.push(pair);
      } else {
        if (implicitKey)
          onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
        if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += `
` + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair.Pair(keyNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        map.items.push(pair);
      }
    }
    if (commentEnd && commentEnd < offset)
      onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
    map.range = [bm.offset, offset, commentEnd ?? offset];
    return map;
  }
  exports.resolveBlockMap = resolveBlockMap;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-block-seq.js
var require_resolve_block_seq = __commonJS(function(exports) {
  var YAMLSeq = require_YAMLSeq();
  var resolveProps = require_resolve_props();
  var utilFlowIndentCheck = require_util_flow_indent_check();
  function resolveBlockSeq({ composeNode, composeEmptyNode }, ctx, bs, onError, tag) {
    const NodeClass = tag?.nodeClass ?? YAMLSeq.YAMLSeq;
    const seq = new NodeClass(ctx.schema);
    if (ctx.atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = bs.offset;
    let commentEnd = null;
    for (const { start, value } of bs.items) {
      const props = resolveProps.resolveProps(start, {
        indicator: "seq-item-ind",
        next: value,
        offset,
        onError,
        parentIndent: bs.indent,
        startOnNewline: true
      });
      if (!props.found) {
        if (props.anchor || props.tag || value) {
          if (value?.type === "block-seq")
            onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
          else
            onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
        } else {
          commentEnd = props.end;
          if (props.comment)
            seq.comment = props.comment;
          continue;
        }
      }
      const node = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
      if (ctx.schema.compat)
        utilFlowIndentCheck.flowIndentCheck(bs.indent, value, onError);
      offset = node.range[2];
      seq.items.push(node);
    }
    seq.range = [bs.offset, offset, commentEnd ?? offset];
    return seq;
  }
  exports.resolveBlockSeq = resolveBlockSeq;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-end.js
var require_resolve_end = __commonJS(function(exports) {
  function resolveEnd(end, offset, reqSpace, onError) {
    let comment = "";
    if (end) {
      let hasSpace = false;
      let sep = "";
      for (const token of end) {
        const { source, type } = token;
        switch (type) {
          case "space":
            hasSpace = true;
            break;
          case "comment": {
            if (reqSpace && !hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += sep + cb;
            sep = "";
            break;
          }
          case "newline":
            if (comment)
              sep += source;
            hasSpace = true;
            break;
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
        }
        offset += source.length;
      }
    }
    return { comment, offset };
  }
  exports.resolveEnd = resolveEnd;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-flow-collection.js
var require_resolve_flow_collection = __commonJS(function(exports) {
  var identity = require_identity();
  var Pair = require_Pair();
  var YAMLMap = require_YAMLMap();
  var YAMLSeq = require_YAMLSeq();
  var resolveEnd = require_resolve_end();
  var resolveProps = require_resolve_props();
  var utilContainsNewline = require_util_contains_newline();
  var utilMapIncludes = require_util_map_includes();
  var blockMsg = "Block collections are not allowed within flow collections";
  var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
  function resolveFlowCollection({ composeNode, composeEmptyNode }, ctx, fc, onError, tag) {
    const isMap = fc.start.source === "{";
    const fcName = isMap ? "flow map" : "flow sequence";
    const NodeClass = tag?.nodeClass ?? (isMap ? YAMLMap.YAMLMap : YAMLSeq.YAMLSeq);
    const coll = new NodeClass(ctx.schema);
    coll.flow = true;
    const atRoot = ctx.atRoot;
    if (atRoot)
      ctx.atRoot = false;
    if (ctx.atKey)
      ctx.atKey = false;
    let offset = fc.offset + fc.start.source.length;
    for (let i = 0;i < fc.items.length; ++i) {
      const collItem = fc.items[i];
      const { start, key, sep, value } = collItem;
      const props = resolveProps.resolveProps(start, {
        flow: fcName,
        indicator: "explicit-key-ind",
        next: key ?? sep?.[0],
        offset,
        onError,
        parentIndent: fc.indent,
        startOnNewline: false
      });
      if (!props.found) {
        if (!props.anchor && !props.tag && !sep && !value) {
          if (i === 0 && props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
          else if (i < fc.items.length - 1)
            onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
          if (props.comment) {
            if (coll.comment)
              coll.comment += `
` + props.comment;
            else
              coll.comment = props.comment;
          }
          offset = props.end;
          continue;
        }
        if (!isMap && ctx.options.strict && utilContainsNewline.containsNewline(key))
          onError(key, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
      }
      if (i === 0) {
        if (props.comma)
          onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
      } else {
        if (!props.comma)
          onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
        if (props.comment) {
          let prevItemComment = "";
          loop:
            for (const st of start) {
              switch (st.type) {
                case "comma":
                case "space":
                  break;
                case "comment":
                  prevItemComment = st.source.substring(1);
                  break loop;
                default:
                  break loop;
              }
            }
          if (prevItemComment) {
            let prev = coll.items[coll.items.length - 1];
            if (identity.isPair(prev))
              prev = prev.value ?? prev.key;
            if (prev.comment)
              prev.comment += `
` + prevItemComment;
            else
              prev.comment = prevItemComment;
            props.comment = props.comment.substring(prevItemComment.length + 1);
          }
        }
      }
      if (!isMap && !sep && !props.found) {
        const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep, null, props, onError);
        coll.items.push(valueNode);
        offset = valueNode.range[2];
        if (isBlock(value))
          onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
      } else {
        ctx.atKey = true;
        const keyStart = props.end;
        const keyNode = key ? composeNode(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
        if (isBlock(key))
          onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
        ctx.atKey = false;
        const valueProps = resolveProps.resolveProps(sep ?? [], {
          flow: fcName,
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (valueProps.found) {
          if (!isMap && !props.found && ctx.options.strict) {
            if (sep)
              for (const st of sep) {
                if (st === valueProps.found)
                  break;
                if (st.type === "newline") {
                  onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                  break;
                }
              }
            if (props.start < valueProps.found.offset - 1024)
              onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
          }
        } else if (value) {
          if ("source" in value && value.source?.[0] === ":")
            onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
          else
            onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
        }
        const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep, null, valueProps, onError) : null;
        if (valueNode) {
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else if (valueProps.comment) {
          if (keyNode.comment)
            keyNode.comment += `
` + valueProps.comment;
          else
            keyNode.comment = valueProps.comment;
        }
        const pair = new Pair.Pair(keyNode, valueNode);
        if (ctx.options.keepSourceTokens)
          pair.srcToken = collItem;
        if (isMap) {
          const map = coll;
          if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
            onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
          map.items.push(pair);
        } else {
          const map = new YAMLMap.YAMLMap(ctx.schema);
          map.flow = true;
          map.items.push(pair);
          const endRange = (valueNode ?? keyNode).range;
          map.range = [keyNode.range[0], endRange[1], endRange[2]];
          coll.items.push(map);
        }
        offset = valueNode ? valueNode.range[2] : valueProps.end;
      }
    }
    const expectedEnd = isMap ? "}" : "]";
    const [ce, ...ee] = fc.end;
    let cePos = offset;
    if (ce?.source === expectedEnd)
      cePos = ce.offset + ce.source.length;
    else {
      const name = fcName[0].toUpperCase() + fcName.substring(1);
      const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
      onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
      if (ce && ce.source.length !== 1)
        ee.unshift(ce);
    }
    if (ee.length > 0) {
      const end = resolveEnd.resolveEnd(ee, cePos, ctx.options.strict, onError);
      if (end.comment) {
        if (coll.comment)
          coll.comment += `
` + end.comment;
        else
          coll.comment = end.comment;
      }
      coll.range = [fc.offset, cePos, end.offset];
    } else {
      coll.range = [fc.offset, cePos, cePos];
    }
    return coll;
  }
  exports.resolveFlowCollection = resolveFlowCollection;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/compose-collection.js
var require_compose_collection = __commonJS(function(exports) {
  var identity = require_identity();
  var Scalar = require_Scalar();
  var YAMLMap = require_YAMLMap();
  var YAMLSeq = require_YAMLSeq();
  var resolveBlockMap = require_resolve_block_map();
  var resolveBlockSeq = require_resolve_block_seq();
  var resolveFlowCollection = require_resolve_flow_collection();
  function resolveCollection(CN, ctx, token, onError, tagName, tag) {
    const coll = token.type === "block-map" ? resolveBlockMap.resolveBlockMap(CN, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq.resolveBlockSeq(CN, ctx, token, onError, tag) : resolveFlowCollection.resolveFlowCollection(CN, ctx, token, onError, tag);
    const Coll = coll.constructor;
    if (tagName === "!" || tagName === Coll.tagName) {
      coll.tag = Coll.tagName;
      return coll;
    }
    if (tagName)
      coll.tag = tagName;
    return coll;
  }
  function composeCollection(CN, ctx, token, props, onError) {
    const tagToken = props.tag;
    const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
    if (token.type === "block-seq") {
      const { anchor, newlineAfterProp: nl } = props;
      const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
      if (lastProp && (!nl || nl.offset < lastProp.offset)) {
        const message = "Missing newline after block sequence props";
        onError(lastProp, "MISSING_CHAR", message);
      }
    }
    const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
    if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.YAMLSeq.tagName && expType === "seq") {
      return resolveCollection(CN, ctx, token, onError, tagName);
    }
    let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
    if (!tag) {
      const kt = ctx.schema.knownTags[tagName];
      if (kt?.collection === expType) {
        ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
        tag = kt;
      } else {
        if (kt) {
          onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
        } else {
          onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
        }
        return resolveCollection(CN, ctx, token, onError, tagName);
      }
    }
    const coll = resolveCollection(CN, ctx, token, onError, tagName, tag);
    const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
    const node = identity.isNode(res) ? res : new Scalar.Scalar(res);
    node.range = coll.range;
    node.tag = tagName;
    if (tag?.format)
      node.format = tag.format;
    return node;
  }
  exports.composeCollection = composeCollection;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-block-scalar.js
var require_resolve_block_scalar = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  function resolveBlockScalar(ctx, scalar, onError) {
    const start = scalar.offset;
    const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
    if (!header)
      return { value: "", type: null, comment: "", range: [start, start, start] };
    const type = header.mode === ">" ? Scalar.Scalar.BLOCK_FOLDED : Scalar.Scalar.BLOCK_LITERAL;
    const lines = scalar.source ? splitLines(scalar.source) : [];
    let chompStart = lines.length;
    for (let i = lines.length - 1;i >= 0; --i) {
      const content = lines[i][1];
      if (content === "" || content === "\r")
        chompStart = i;
      else
        break;
    }
    if (chompStart === 0) {
      const value = header.chomp === "+" && lines.length > 0 ? `
`.repeat(Math.max(1, lines.length - 1)) : "";
      let end = start + header.length;
      if (scalar.source)
        end += scalar.source.length;
      return { value, type, comment: header.comment, range: [start, end, end] };
    }
    let trimIndent = scalar.indent + header.indent;
    let offset = scalar.offset + header.length;
    let contentStart = 0;
    for (let i = 0;i < chompStart; ++i) {
      const [indent, content] = lines[i];
      if (content === "" || content === "\r") {
        if (header.indent === 0 && indent.length > trimIndent)
          trimIndent = indent.length;
      } else {
        if (indent.length < trimIndent) {
          const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
          onError(offset + indent.length, "MISSING_CHAR", message);
        }
        if (header.indent === 0)
          trimIndent = indent.length;
        contentStart = i;
        if (trimIndent === 0 && !ctx.atRoot) {
          const message = "Block scalar values in collections must be indented";
          onError(offset, "BAD_INDENT", message);
        }
        break;
      }
      offset += indent.length + content.length + 1;
    }
    for (let i = lines.length - 1;i >= chompStart; --i) {
      if (lines[i][0].length > trimIndent)
        chompStart = i + 1;
    }
    let value = "";
    let sep = "";
    let prevMoreIndented = false;
    for (let i = 0;i < contentStart; ++i)
      value += lines[i][0].slice(trimIndent) + `
`;
    for (let i = contentStart;i < chompStart; ++i) {
      let [indent, content] = lines[i];
      offset += indent.length + content.length + 1;
      const crlf = content[content.length - 1] === "\r";
      if (crlf)
        content = content.slice(0, -1);
      if (content && indent.length < trimIndent) {
        const src = header.indent ? "explicit indentation indicator" : "first line";
        const message = `Block scalar lines must not be less indented than their ${src}`;
        onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
        indent = "";
      }
      if (type === Scalar.Scalar.BLOCK_LITERAL) {
        value += sep + indent.slice(trimIndent) + content;
        sep = `
`;
      } else if (indent.length > trimIndent || content[0] === "\t") {
        if (sep === " ")
          sep = `
`;
        else if (!prevMoreIndented && sep === `
`)
          sep = `

`;
        value += sep + indent.slice(trimIndent) + content;
        sep = `
`;
        prevMoreIndented = true;
      } else if (content === "") {
        if (sep === `
`)
          value += `
`;
        else
          sep = `
`;
      } else {
        value += sep + content;
        sep = " ";
        prevMoreIndented = false;
      }
    }
    switch (header.chomp) {
      case "-":
        break;
      case "+":
        for (let i = chompStart;i < lines.length; ++i)
          value += `
` + lines[i][0].slice(trimIndent);
        if (value[value.length - 1] !== `
`)
          value += `
`;
        break;
      default:
        value += `
`;
    }
    const end = start + header.length + scalar.source.length;
    return { value, type, comment: header.comment, range: [start, end, end] };
  }
  function parseBlockScalarHeader({ offset, props }, strict, onError) {
    if (props[0].type !== "block-scalar-header") {
      onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
      return null;
    }
    const { source } = props[0];
    const mode = source[0];
    let indent = 0;
    let chomp = "";
    let error = -1;
    for (let i = 1;i < source.length; ++i) {
      const ch = source[i];
      if (!chomp && (ch === "-" || ch === "+"))
        chomp = ch;
      else {
        const n = Number(ch);
        if (!indent && n)
          indent = n;
        else if (error === -1)
          error = offset + i;
      }
    }
    if (error !== -1)
      onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
    let hasSpace = false;
    let comment = "";
    let length = source.length;
    for (let i = 1;i < props.length; ++i) {
      const token = props[i];
      switch (token.type) {
        case "space":
          hasSpace = true;
        case "newline":
          length += token.source.length;
          break;
        case "comment":
          if (strict && !hasSpace) {
            const message = "Comments must be separated from other tokens by white space characters";
            onError(token, "MISSING_CHAR", message);
          }
          length += token.source.length;
          comment = token.source.substring(1);
          break;
        case "error":
          onError(token, "UNEXPECTED_TOKEN", token.message);
          length += token.source.length;
          break;
        default: {
          const message = `Unexpected token in block scalar header: ${token.type}`;
          onError(token, "UNEXPECTED_TOKEN", message);
          const ts = token.source;
          if (ts && typeof ts === "string")
            length += ts.length;
        }
      }
    }
    return { mode, indent, chomp, comment, length };
  }
  function splitLines(source) {
    const split = source.split(/\n( *)/);
    const first = split[0];
    const m = first.match(/^( *)/);
    const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
    const lines = [line0];
    for (let i = 1;i < split.length; i += 2)
      lines.push([split[i], split[i + 1]]);
    return lines;
  }
  exports.resolveBlockScalar = resolveBlockScalar;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/resolve-flow-scalar.js
var require_resolve_flow_scalar = __commonJS(function(exports) {
  var Scalar = require_Scalar();
  var resolveEnd = require_resolve_end();
  function resolveFlowScalar(scalar, strict, onError) {
    const { offset, type, source, end } = scalar;
    let _type;
    let value;
    const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
    switch (type) {
      case "scalar":
        _type = Scalar.Scalar.PLAIN;
        value = plainValue(source, _onError);
        break;
      case "single-quoted-scalar":
        _type = Scalar.Scalar.QUOTE_SINGLE;
        value = singleQuotedValue(source, _onError);
        break;
      case "double-quoted-scalar":
        _type = Scalar.Scalar.QUOTE_DOUBLE;
        value = doubleQuotedValue(source, _onError);
        break;
      default:
        onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
        return {
          value: "",
          type: null,
          comment: "",
          range: [offset, offset + source.length, offset + source.length]
        };
    }
    const valueEnd = offset + source.length;
    const re = resolveEnd.resolveEnd(end, valueEnd, strict, onError);
    return {
      value,
      type: _type,
      comment: re.comment,
      range: [offset, valueEnd, re.offset]
    };
  }
  function plainValue(source, onError) {
    let badChar = "";
    switch (source[0]) {
      case "\t":
        badChar = "a tab character";
        break;
      case ",":
        badChar = "flow indicator character ,";
        break;
      case "%":
        badChar = "directive indicator character %";
        break;
      case "|":
      case ">": {
        badChar = `block scalar indicator ${source[0]}`;
        break;
      }
      case "@":
      case "`": {
        badChar = `reserved character ${source[0]}`;
        break;
      }
    }
    if (badChar)
      onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
    return unfoldLines(source);
  }
  function singleQuotedValue(source, onError) {
    if (source[source.length - 1] !== "'" || source.length === 1)
      onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
    return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
  }
  function unfoldLines(source) {
    const line = /(.*?)\r?\n/sy;
    let match = line.exec(source);
    if (!match)
      return source;
    let trimEnd, trimBoth;
    try {
      trimEnd = new RegExp("(?<![ \t])[ \t]+$");
      trimBoth = new RegExp("^[ \t]+|(?<![ \t])[ \t]+$", "g");
    } catch {
      trimEnd = /[ \t]+$/;
      trimBoth = /^[ \t]+|[ \t]+$/g;
    }
    let res = match[1].replace(trimEnd, "");
    let sep = " ";
    let pos = line.lastIndex;
    while (match = line.exec(source)) {
      const lm = match[1].replace(trimBoth, "");
      if (lm === "") {
        if (sep === `
`)
          res += sep;
        else
          sep = `
`;
      } else {
        res += sep + lm;
        sep = " ";
      }
      pos = line.lastIndex;
    }
    const last = /[ \t]*(.*)/sy;
    last.lastIndex = pos;
    match = last.exec(source);
    return res + sep + (match?.[1] ?? "");
  }
  function doubleQuotedValue(source, onError) {
    let res = "";
    for (let i = 1;i < source.length - 1; ++i) {
      const ch = source[i];
      if (ch === "\r" && source[i + 1] === `
`)
        continue;
      if (ch === `
`) {
        const { fold, offset } = foldNewline(source, i);
        res += fold;
        i = offset;
      } else if (ch === "\\") {
        let next = source[++i];
        const cc = escapeCodes[next];
        if (cc)
          res += cc;
        else if (next === `
`) {
          next = source[i + 1];
          while (next === " " || next === "\t")
            next = source[++i + 1];
        } else if (next === "\r" && source[i + 1] === `
`) {
          next = source[++i + 1];
          while (next === " " || next === "\t")
            next = source[++i + 1];
        } else if (next === "x" || next === "u" || next === "U") {
          const length = next === "x" ? 2 : next === "u" ? 4 : 8;
          res += parseCharCode(source, i + 1, length, onError);
          i += length;
        } else {
          const raw = source.substr(i - 1, 2);
          onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
          res += raw;
        }
      } else if (ch === " " || ch === "\t") {
        const wsStart = i;
        let next = source[i + 1];
        while (next === " " || next === "\t")
          next = source[++i + 1];
        if (next !== `
` && !(next === "\r" && source[i + 2] === `
`))
          res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
      } else {
        res += ch;
      }
    }
    if (source[source.length - 1] !== '"' || source.length === 1)
      onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
    return res;
  }
  function foldNewline(source, offset) {
    let fold = "";
    let ch = source[offset + 1];
    while (ch === " " || ch === "\t" || ch === `
` || ch === "\r") {
      if (ch === "\r" && source[offset + 2] !== `
`)
        break;
      if (ch === `
`)
        fold += `
`;
      offset += 1;
      ch = source[offset + 1];
    }
    if (!fold)
      fold = " ";
    return { fold, offset };
  }
  var escapeCodes = {
    "0": "\x00",
    a: "\x07",
    b: "\b",
    e: "\x1B",
    f: "\f",
    n: `
`,
    r: "\r",
    t: "\t",
    v: "\v",
    N: "",
    _: " ",
    L: "\u2028",
    P: "\u2029",
    " ": " ",
    '"': '"',
    "/": "/",
    "\\": "\\",
    "\t": "\t"
  };
  function parseCharCode(source, offset, length, onError) {
    const cc = source.substr(offset, length);
    const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
    const code = ok ? parseInt(cc, 16) : NaN;
    try {
      return String.fromCodePoint(code);
    } catch {
      const raw = source.substr(offset - 2, length + 2);
      onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
      return raw;
    }
  }
  exports.resolveFlowScalar = resolveFlowScalar;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/compose-scalar.js
var require_compose_scalar = __commonJS(function(exports) {
  var identity = require_identity();
  var Scalar = require_Scalar();
  var resolveBlockScalar = require_resolve_block_scalar();
  var resolveFlowScalar = require_resolve_flow_scalar();
  function composeScalar(ctx, token, tagToken, onError) {
    const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar.resolveBlockScalar(ctx, token, onError) : resolveFlowScalar.resolveFlowScalar(token, ctx.options.strict, onError);
    const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
    let tag;
    if (ctx.options.stringKeys && ctx.atKey) {
      tag = ctx.schema[identity.SCALAR];
    } else if (tagName)
      tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
    else if (token.type === "scalar")
      tag = findScalarTagByTest(ctx, value, token, onError);
    else
      tag = ctx.schema[identity.SCALAR];
    let scalar;
    try {
      const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
      scalar = identity.isScalar(res) ? res : new Scalar.Scalar(res);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
      scalar = new Scalar.Scalar(value);
    }
    scalar.range = range;
    scalar.source = value;
    if (type)
      scalar.type = type;
    if (tagName)
      scalar.tag = tagName;
    if (tag.format)
      scalar.format = tag.format;
    if (comment)
      scalar.comment = comment;
    return scalar;
  }
  function findScalarTagByName(schema, value, tagName, tagToken, onError) {
    if (tagName === "!")
      return schema[identity.SCALAR];
    const matchWithTest = [];
    for (const tag of schema.tags) {
      if (!tag.collection && tag.tag === tagName) {
        if (tag.default && tag.test)
          matchWithTest.push(tag);
        else
          return tag;
      }
    }
    for (const tag of matchWithTest)
      if (tag.test?.test(value))
        return tag;
    const kt = schema.knownTags[tagName];
    if (kt && !kt.collection) {
      schema.tags.push(Object.assign({}, kt, { default: false, test: undefined }));
      return kt;
    }
    onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
    return schema[identity.SCALAR];
  }
  function findScalarTagByTest({ atKey, directives, schema }, value, token, onError) {
    const tag = schema.tags.find((tag) => (tag.default === true || atKey && tag.default === "key") && tag.test?.test(value)) || schema[identity.SCALAR];
    if (schema.compat) {
      const compat = schema.compat.find((tag) => tag.default && tag.test?.test(value)) ?? schema[identity.SCALAR];
      if (tag.tag !== compat.tag) {
        const ts = directives.tagString(tag.tag);
        const cs = directives.tagString(compat.tag);
        const msg = `Value may be parsed as either ${ts} or ${cs}`;
        onError(token, "TAG_RESOLVE_FAILED", msg, true);
      }
    }
    return tag;
  }
  exports.composeScalar = composeScalar;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/util-empty-scalar-position.js
var require_util_empty_scalar_position = __commonJS(function(exports) {
  function emptyScalarPosition(offset, before, pos) {
    if (before) {
      pos ?? (pos = before.length);
      for (let i = pos - 1;i >= 0; --i) {
        let st = before[i];
        switch (st.type) {
          case "space":
          case "comment":
          case "newline":
            offset -= st.source.length;
            continue;
        }
        st = before[++i];
        while (st?.type === "space") {
          offset += st.source.length;
          st = before[++i];
        }
        break;
      }
    }
    return offset;
  }
  exports.emptyScalarPosition = emptyScalarPosition;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/compose-node.js
var require_compose_node = __commonJS(function(exports) {
  var Alias = require_Alias();
  var identity = require_identity();
  var composeCollection = require_compose_collection();
  var composeScalar = require_compose_scalar();
  var resolveEnd = require_resolve_end();
  var utilEmptyScalarPosition = require_util_empty_scalar_position();
  var CN = { composeNode, composeEmptyNode };
  function composeNode(ctx, token, props, onError) {
    const atKey = ctx.atKey;
    const { spaceBefore, comment, anchor, tag } = props;
    let node;
    let isSrcToken = true;
    switch (token.type) {
      case "alias":
        node = composeAlias(ctx, token, onError);
        if (anchor || tag)
          onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
        break;
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "block-scalar":
        node = composeScalar.composeScalar(ctx, token, tag, onError);
        if (anchor)
          node.anchor = anchor.source.substring(1);
        break;
      case "block-map":
      case "block-seq":
      case "flow-collection":
        try {
          node = composeCollection.composeCollection(CN, ctx, token, props, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          onError(token, "RESOURCE_EXHAUSTION", message);
        }
        break;
      default: {
        const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
        onError(token, "UNEXPECTED_TOKEN", message);
        isSrcToken = false;
      }
    }
    node ?? (node = composeEmptyNode(ctx, token.offset, undefined, null, props, onError));
    if (anchor && node.anchor === "")
      onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    if (atKey && ctx.options.stringKeys && (!identity.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
      const msg = "With stringKeys, all keys must be strings";
      onError(tag ?? token, "NON_STRING_KEY", msg);
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      if (token.type === "scalar" && token.source === "")
        node.comment = comment;
      else
        node.commentBefore = comment;
    }
    if (ctx.options.keepSourceTokens && isSrcToken)
      node.srcToken = token;
    return node;
  }
  function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
    const token = {
      type: "scalar",
      offset: utilEmptyScalarPosition.emptyScalarPosition(offset, before, pos),
      indent: -1,
      source: ""
    };
    const node = composeScalar.composeScalar(ctx, token, tag, onError);
    if (anchor) {
      node.anchor = anchor.source.substring(1);
      if (node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
    }
    if (spaceBefore)
      node.spaceBefore = true;
    if (comment) {
      node.comment = comment;
      node.range[2] = end;
    }
    return node;
  }
  function composeAlias({ options }, { offset, source, end }, onError) {
    const alias = new Alias.Alias(source.substring(1));
    if (alias.source === "")
      onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
    if (alias.source.endsWith(":"))
      onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
    const valueEnd = offset + source.length;
    const re = resolveEnd.resolveEnd(end, valueEnd, options.strict, onError);
    alias.range = [offset, valueEnd, re.offset];
    if (re.comment)
      alias.comment = re.comment;
    return alias;
  }
  exports.composeEmptyNode = composeEmptyNode;
  exports.composeNode = composeNode;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/compose-doc.js
var require_compose_doc = __commonJS(function(exports) {
  var Document = require_Document();
  var composeNode = require_compose_node();
  var resolveEnd = require_resolve_end();
  var resolveProps = require_resolve_props();
  function composeDoc(options, directives, { offset, start, value, end }, onError) {
    const opts = Object.assign({ _directives: directives }, options);
    const doc = new Document.Document(undefined, opts);
    const ctx = {
      atKey: false,
      atRoot: true,
      directives: doc.directives,
      options: doc.options,
      schema: doc.schema
    };
    const props = resolveProps.resolveProps(start, {
      indicator: "doc-start",
      next: value ?? end?.[0],
      offset,
      onError,
      parentIndent: 0,
      startOnNewline: true
    });
    if (props.found) {
      doc.directives.docStart = true;
      if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
        onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
    }
    doc.contents = value ? composeNode.composeNode(ctx, value, props, onError) : composeNode.composeEmptyNode(ctx, props.end, start, null, props, onError);
    const contentEnd = doc.contents.range[2];
    const re = resolveEnd.resolveEnd(end, contentEnd, false, onError);
    if (re.comment)
      doc.comment = re.comment;
    doc.range = [offset, contentEnd, re.offset];
    return doc;
  }
  exports.composeDoc = composeDoc;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/compose/composer.js
var require_composer = __commonJS(function(exports) {
  var node_process = __require("process");
  var directives = require_directives();
  var Document = require_Document();
  var errors = require_errors();
  var identity = require_identity();
  var composeDoc = require_compose_doc();
  var resolveEnd = require_resolve_end();
  function getErrorPos(src) {
    if (typeof src === "number")
      return [src, src + 1];
    if (Array.isArray(src))
      return src.length === 2 ? src : [src[0], src[1]];
    const { offset, source } = src;
    return [offset, offset + (typeof source === "string" ? source.length : 1)];
  }
  function parsePrelude(prelude) {
    let comment = "";
    let atComment = false;
    let afterEmptyLine = false;
    for (let i = 0;i < prelude.length; ++i) {
      const source = prelude[i];
      switch (source[0]) {
        case "#":
          comment += (comment === "" ? "" : afterEmptyLine ? `

` : `
`) + (source.substring(1) || " ");
          atComment = true;
          afterEmptyLine = false;
          break;
        case "%":
          if (prelude[i + 1]?.[0] !== "#")
            i += 1;
          atComment = false;
          break;
        default:
          if (!atComment)
            afterEmptyLine = true;
          atComment = false;
      }
    }
    return { comment, afterEmptyLine };
  }

  class Composer {
    constructor(options = {}) {
      this.doc = null;
      this.atDirectives = false;
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
      this.onError = (source, code, message, warning) => {
        const pos = getErrorPos(source);
        if (warning)
          this.warnings.push(new errors.YAMLWarning(pos, code, message));
        else
          this.errors.push(new errors.YAMLParseError(pos, code, message));
      };
      this.directives = new directives.Directives({ version: options.version || "1.2" });
      this.options = options;
    }
    decorate(doc, afterDoc) {
      const { comment, afterEmptyLine } = parsePrelude(this.prelude);
      if (comment) {
        const dc = doc.contents;
        if (afterDoc) {
          doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
        } else if (afterEmptyLine || doc.directives.docStart || !dc) {
          doc.commentBefore = comment;
        } else if (identity.isCollection(dc) && !dc.flow && dc.items.length > 0) {
          let it = dc.items[0];
          if (identity.isPair(it))
            it = it.key;
          const cb = it.commentBefore;
          it.commentBefore = cb ? `${comment}
${cb}` : comment;
        } else {
          const cb = dc.commentBefore;
          dc.commentBefore = cb ? `${comment}
${cb}` : comment;
        }
      }
      if (afterDoc) {
        for (let i = 0;i < this.errors.length; ++i)
          doc.errors.push(this.errors[i]);
        for (let i = 0;i < this.warnings.length; ++i)
          doc.warnings.push(this.warnings[i]);
      } else {
        doc.errors = this.errors;
        doc.warnings = this.warnings;
      }
      this.prelude = [];
      this.errors = [];
      this.warnings = [];
    }
    streamInfo() {
      return {
        comment: parsePrelude(this.prelude).comment,
        directives: this.directives,
        errors: this.errors,
        warnings: this.warnings
      };
    }
    *compose(tokens, forceDoc = false, endOffset = -1) {
      for (const token of tokens)
        yield* this.next(token);
      yield* this.end(forceDoc, endOffset);
    }
    *next(token) {
      if (node_process.env.LOG_STREAM)
        console.dir(token, { depth: null });
      switch (token.type) {
        case "directive":
          this.directives.add(token.source, (offset, message, warning) => {
            const pos = getErrorPos(token);
            pos[0] += offset;
            this.onError(pos, "BAD_DIRECTIVE", message, warning);
          });
          this.prelude.push(token.source);
          this.atDirectives = true;
          break;
        case "document": {
          const doc = composeDoc.composeDoc(this.options, this.directives, token, this.onError);
          if (this.atDirectives && !doc.directives.docStart)
            this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
          this.decorate(doc, false);
          if (this.doc)
            yield this.doc;
          this.doc = doc;
          this.atDirectives = false;
          break;
        }
        case "byte-order-mark":
        case "space":
          break;
        case "comment":
        case "newline":
          this.prelude.push(token.source);
          break;
        case "error": {
          const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
          const error = new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
          if (this.atDirectives || !this.doc)
            this.errors.push(error);
          else
            this.doc.errors.push(error);
          break;
        }
        case "doc-end": {
          if (!this.doc) {
            const msg = "Unexpected doc-end without preceding document";
            this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
            break;
          }
          this.doc.directives.docEnd = true;
          const end = resolveEnd.resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
          this.decorate(this.doc, true);
          if (end.comment) {
            const dc = this.doc.comment;
            this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
          }
          this.doc.range[2] = end.offset;
          break;
        }
        default:
          this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
      }
    }
    *end(forceDoc = false, endOffset = -1) {
      if (this.doc) {
        this.decorate(this.doc, true);
        yield this.doc;
        this.doc = null;
      } else if (forceDoc) {
        const opts = Object.assign({ _directives: this.directives }, this.options);
        const doc = new Document.Document(undefined, opts);
        if (this.atDirectives)
          this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
        doc.range = [0, endOffset, endOffset];
        this.decorate(doc, false);
        yield doc;
      }
    }
  }
  exports.Composer = Composer;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/cst-scalar.js
var require_cst_scalar = __commonJS(function(exports) {
  var resolveBlockScalar = require_resolve_block_scalar();
  var resolveFlowScalar = require_resolve_flow_scalar();
  var errors = require_errors();
  var stringifyString = require_stringifyString();
  function resolveAsScalar(token, strict = true, onError) {
    if (token) {
      const _onError = (pos, code, message) => {
        const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
        if (onError)
          onError(offset, code, message);
        else
          throw new errors.YAMLParseError([offset, offset + 1], code, message);
      };
      switch (token.type) {
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return resolveFlowScalar.resolveFlowScalar(token, strict, _onError);
        case "block-scalar":
          return resolveBlockScalar.resolveBlockScalar({ options: { strict } }, token, _onError);
      }
    }
    return null;
  }
  function createScalarToken(value, context) {
    const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
    const source = stringifyString.stringifyString({ type, value }, {
      implicitKey,
      indent: indent > 0 ? " ".repeat(indent) : "",
      inFlow,
      options: { blockQuote: true, lineWidth: -1 }
    });
    const end = context.end ?? [
      { type: "newline", offset: -1, indent, source: `
` }
    ];
    switch (source[0]) {
      case "|":
      case ">": {
        const he = source.indexOf(`
`);
        const head = source.substring(0, he);
        const body = source.substring(he + 1) + `
`;
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, end))
          props.push({ type: "newline", offset: -1, indent, source: `
` });
        return { type: "block-scalar", offset, indent, props, source: body };
      }
      case '"':
        return { type: "double-quoted-scalar", offset, indent, source, end };
      case "'":
        return { type: "single-quoted-scalar", offset, indent, source, end };
      default:
        return { type: "scalar", offset, indent, source, end };
    }
  }
  function setScalarValue(token, value, context = {}) {
    let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
    let indent = "indent" in token ? token.indent : null;
    if (afterKey && typeof indent === "number")
      indent += 2;
    if (!type)
      switch (token.type) {
        case "single-quoted-scalar":
          type = "QUOTE_SINGLE";
          break;
        case "double-quoted-scalar":
          type = "QUOTE_DOUBLE";
          break;
        case "block-scalar": {
          const header = token.props[0];
          if (header.type !== "block-scalar-header")
            throw new Error("Invalid block scalar header");
          type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
          break;
        }
        default:
          type = "PLAIN";
      }
    const source = stringifyString.stringifyString({ type, value }, {
      implicitKey: implicitKey || indent === null,
      indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
      inFlow,
      options: { blockQuote: true, lineWidth: -1 }
    });
    switch (source[0]) {
      case "|":
      case ">":
        setBlockScalarValue(token, source);
        break;
      case '"':
        setFlowScalarValue(token, source, "double-quoted-scalar");
        break;
      case "'":
        setFlowScalarValue(token, source, "single-quoted-scalar");
        break;
      default:
        setFlowScalarValue(token, source, "scalar");
    }
  }
  function setBlockScalarValue(token, source) {
    const he = source.indexOf(`
`);
    const head = source.substring(0, he);
    const body = source.substring(he + 1) + `
`;
    if (token.type === "block-scalar") {
      const header = token.props[0];
      if (header.type !== "block-scalar-header")
        throw new Error("Invalid block scalar header");
      header.source = head;
      token.source = body;
    } else {
      const { offset } = token;
      const indent = "indent" in token ? token.indent : -1;
      const props = [
        { type: "block-scalar-header", offset, indent, source: head }
      ];
      if (!addEndtoBlockProps(props, "end" in token ? token.end : undefined))
        props.push({ type: "newline", offset: -1, indent, source: `
` });
      for (const key of Object.keys(token))
        if (key !== "type" && key !== "offset")
          delete token[key];
      Object.assign(token, { type: "block-scalar", indent, props, source: body });
    }
  }
  function addEndtoBlockProps(props, end) {
    if (end)
      for (const st of end)
        switch (st.type) {
          case "space":
          case "comment":
            props.push(st);
            break;
          case "newline":
            props.push(st);
            return true;
        }
    return false;
  }
  function setFlowScalarValue(token, source, type) {
    switch (token.type) {
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        token.type = type;
        token.source = source;
        break;
      case "block-scalar": {
        const end = token.props.slice(1);
        let oa = source.length;
        if (token.props[0].type === "block-scalar-header")
          oa -= token.props[0].source.length;
        for (const tok of end)
          tok.offset += oa;
        delete token.props;
        Object.assign(token, { type, source, end });
        break;
      }
      case "block-map":
      case "block-seq": {
        const offset = token.offset + source.length;
        const nl = { type: "newline", offset, indent: token.indent, source: `
` };
        delete token.items;
        Object.assign(token, { type, source, end: [nl] });
        break;
      }
      default: {
        const indent = "indent" in token ? token.indent : -1;
        const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
        for (const key of Object.keys(token))
          if (key !== "type" && key !== "offset")
            delete token[key];
        Object.assign(token, { type, indent, source, end });
      }
    }
  }
  exports.createScalarToken = createScalarToken;
  exports.resolveAsScalar = resolveAsScalar;
  exports.setScalarValue = setScalarValue;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/cst-stringify.js
var require_cst_stringify = __commonJS(function(exports) {
  var stringify = (cst) => ("type" in cst) ? stringifyToken(cst) : stringifyItem(cst);
  function stringifyToken(token) {
    switch (token.type) {
      case "block-scalar": {
        let res = "";
        for (const tok of token.props)
          res += stringifyToken(tok);
        return res + token.source;
      }
      case "block-map":
      case "block-seq": {
        let res = "";
        for (const item of token.items)
          res += stringifyItem(item);
        return res;
      }
      case "flow-collection": {
        let res = token.start.source;
        for (const item of token.items)
          res += stringifyItem(item);
        for (const st of token.end)
          res += st.source;
        return res;
      }
      case "document": {
        let res = stringifyItem(token);
        if (token.end)
          for (const st of token.end)
            res += st.source;
        return res;
      }
      default: {
        let res = token.source;
        if ("end" in token && token.end)
          for (const st of token.end)
            res += st.source;
        return res;
      }
    }
  }
  function stringifyItem({ start, key, sep, value }) {
    let res = "";
    for (const st of start)
      res += st.source;
    if (key)
      res += stringifyToken(key);
    if (sep)
      for (const st of sep)
        res += st.source;
    if (value)
      res += stringifyToken(value);
    return res;
  }
  exports.stringify = stringify;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/cst-visit.js
var require_cst_visit = __commonJS(function(exports) {
  var BREAK = Symbol("break visit");
  var SKIP = Symbol("skip children");
  var REMOVE = Symbol("remove item");
  function visit(cst, visitor) {
    if ("type" in cst && cst.type === "document")
      cst = { start: cst.start, value: cst.value };
    _visit(Object.freeze([]), cst, visitor);
  }
  visit.BREAK = BREAK;
  visit.SKIP = SKIP;
  visit.REMOVE = REMOVE;
  visit.itemAtPath = (cst, path) => {
    let item = cst;
    for (const [field, index] of path) {
      const tok = item?.[field];
      if (tok && "items" in tok) {
        item = tok.items[index];
      } else
        return;
    }
    return item;
  };
  visit.parentCollection = (cst, path) => {
    const parent = visit.itemAtPath(cst, path.slice(0, -1));
    const field = path[path.length - 1][0];
    const coll = parent?.[field];
    if (coll && "items" in coll)
      return coll;
    throw new Error("Parent collection not found");
  };
  function _visit(path, item, visitor) {
    let ctrl = visitor(item, path);
    if (typeof ctrl === "symbol")
      return ctrl;
    for (const field of ["key", "value"]) {
      const token = item[field];
      if (token && "items" in token) {
        for (let i = 0;i < token.items.length; ++i) {
          const ci = _visit(Object.freeze(path.concat([[field, i]])), token.items[i], visitor);
          if (typeof ci === "number")
            i = ci - 1;
          else if (ci === BREAK)
            return BREAK;
          else if (ci === REMOVE) {
            token.items.splice(i, 1);
            i -= 1;
          }
        }
        if (typeof ctrl === "function" && field === "key")
          ctrl = ctrl(item, path);
      }
    }
    return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
  }
  exports.visit = visit;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/cst.js
var require_cst = __commonJS(function(exports) {
  var cstScalar = require_cst_scalar();
  var cstStringify = require_cst_stringify();
  var cstVisit = require_cst_visit();
  var BOM = "\uFEFF";
  var DOCUMENT = "\x02";
  var FLOW_END = "\x18";
  var SCALAR = "\x1F";
  var isCollection = (token) => !!token && ("items" in token);
  var isScalar = (token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar");
  function prettyToken(token) {
    switch (token) {
      case BOM:
        return "<BOM>";
      case DOCUMENT:
        return "<DOC>";
      case FLOW_END:
        return "<FLOW_END>";
      case SCALAR:
        return "<SCALAR>";
      default:
        return JSON.stringify(token);
    }
  }
  function tokenType(source) {
    switch (source) {
      case BOM:
        return "byte-order-mark";
      case DOCUMENT:
        return "doc-mode";
      case FLOW_END:
        return "flow-error-end";
      case SCALAR:
        return "scalar";
      case "---":
        return "doc-start";
      case "...":
        return "doc-end";
      case "":
      case `
`:
      case `\r
`:
        return "newline";
      case "-":
        return "seq-item-ind";
      case "?":
        return "explicit-key-ind";
      case ":":
        return "map-value-ind";
      case "{":
        return "flow-map-start";
      case "}":
        return "flow-map-end";
      case "[":
        return "flow-seq-start";
      case "]":
        return "flow-seq-end";
      case ",":
        return "comma";
    }
    switch (source[0]) {
      case " ":
      case "\t":
        return "space";
      case "#":
        return "comment";
      case "%":
        return "directive-line";
      case "*":
        return "alias";
      case "&":
        return "anchor";
      case "!":
        return "tag";
      case "'":
        return "single-quoted-scalar";
      case '"':
        return "double-quoted-scalar";
      case "|":
      case ">":
        return "block-scalar-header";
    }
    return null;
  }
  exports.createScalarToken = cstScalar.createScalarToken;
  exports.resolveAsScalar = cstScalar.resolveAsScalar;
  exports.setScalarValue = cstScalar.setScalarValue;
  exports.stringify = cstStringify.stringify;
  exports.visit = cstVisit.visit;
  exports.BOM = BOM;
  exports.DOCUMENT = DOCUMENT;
  exports.FLOW_END = FLOW_END;
  exports.SCALAR = SCALAR;
  exports.isCollection = isCollection;
  exports.isScalar = isScalar;
  exports.prettyToken = prettyToken;
  exports.tokenType = tokenType;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/lexer.js
var require_lexer = __commonJS(function(exports) {
  var cst = require_cst();
  function isEmpty(ch) {
    switch (ch) {
      case undefined:
      case " ":
      case `
`:
      case "\r":
      case "\t":
        return true;
      default:
        return false;
    }
  }
  var hexDigits = new Set("0123456789ABCDEFabcdef");
  var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
  var flowIndicatorChars = new Set(",[]{}");
  var invalidAnchorChars = new Set(` ,[]{}
\r	`);
  var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);

  class Lexer {
    constructor() {
      this.atEnd = false;
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      this.buffer = "";
      this.flowKey = false;
      this.flowLevel = 0;
      this.indentNext = 0;
      this.indentValue = 0;
      this.lineEndPos = null;
      this.next = null;
      this.pos = 0;
    }
    *lex(source, incomplete = false) {
      if (source) {
        if (typeof source !== "string")
          throw TypeError("source is not a string");
        this.buffer = this.buffer ? this.buffer + source : source;
        this.lineEndPos = null;
      }
      this.atEnd = !incomplete;
      let next = this.next ?? "stream";
      while (next && (incomplete || this.hasChars(1)))
        next = yield* this.parseNext(next);
    }
    atLineEnd() {
      let i = this.pos;
      let ch = this.buffer[i];
      while (ch === " " || ch === "\t")
        ch = this.buffer[++i];
      if (!ch || ch === "#" || ch === `
`)
        return true;
      if (ch === "\r")
        return this.buffer[i + 1] === `
`;
      return false;
    }
    charAt(n) {
      return this.buffer[this.pos + n];
    }
    continueScalar(offset) {
      let ch = this.buffer[offset];
      if (this.indentNext > 0) {
        let indent = 0;
        while (ch === " ")
          ch = this.buffer[++indent + offset];
        if (ch === "\r") {
          const next = this.buffer[indent + offset + 1];
          if (next === `
` || !next && !this.atEnd)
            return offset + indent + 1;
        }
        return ch === `
` || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
      }
      if (ch === "-" || ch === ".") {
        const dt = this.buffer.substr(offset, 3);
        if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
          return -1;
      }
      return offset;
    }
    getLine() {
      let end = this.lineEndPos;
      if (typeof end !== "number" || end !== -1 && end < this.pos) {
        end = this.buffer.indexOf(`
`, this.pos);
        this.lineEndPos = end;
      }
      if (end === -1)
        return this.atEnd ? this.buffer.substring(this.pos) : null;
      if (this.buffer[end - 1] === "\r")
        end -= 1;
      return this.buffer.substring(this.pos, end);
    }
    hasChars(n) {
      return this.pos + n <= this.buffer.length;
    }
    setNext(state) {
      this.buffer = this.buffer.substring(this.pos);
      this.pos = 0;
      this.lineEndPos = null;
      this.next = state;
      return null;
    }
    peek(n) {
      return this.buffer.substr(this.pos, n);
    }
    *parseNext(next) {
      switch (next) {
        case "stream":
          return yield* this.parseStream();
        case "line-start":
          return yield* this.parseLineStart();
        case "block-start":
          return yield* this.parseBlockStart();
        case "doc":
          return yield* this.parseDocument();
        case "flow":
          return yield* this.parseFlowCollection();
        case "quoted-scalar":
          return yield* this.parseQuotedScalar();
        case "block-scalar":
          return yield* this.parseBlockScalar();
        case "plain-scalar":
          return yield* this.parsePlainScalar();
      }
    }
    *parseStream() {
      let line = this.getLine();
      if (line === null)
        return this.setNext("stream");
      if (line[0] === cst.BOM) {
        yield* this.pushCount(1);
        line = line.substring(1);
      }
      if (line[0] === "%") {
        let dirEnd = line.length;
        let cs = line.indexOf("#");
        while (cs !== -1) {
          const ch = line[cs - 1];
          if (ch === " " || ch === "\t") {
            dirEnd = cs - 1;
            break;
          } else {
            cs = line.indexOf("#", cs + 1);
          }
        }
        while (true) {
          const ch = line[dirEnd - 1];
          if (ch === " " || ch === "\t")
            dirEnd -= 1;
          else
            break;
        }
        const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
        yield* this.pushCount(line.length - n);
        this.pushNewline();
        return "stream";
      }
      if (this.atLineEnd()) {
        const sp = yield* this.pushSpaces(true);
        yield* this.pushCount(line.length - sp);
        yield* this.pushNewline();
        return "stream";
      }
      yield cst.DOCUMENT;
      return yield* this.parseLineStart();
    }
    *parseLineStart() {
      const ch = this.charAt(0);
      if (!ch && !this.atEnd)
        return this.setNext("line-start");
      if (ch === "-" || ch === ".") {
        if (!this.atEnd && !this.hasChars(4))
          return this.setNext("line-start");
        const s = this.peek(3);
        if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
          yield* this.pushCount(3);
          this.indentValue = 0;
          this.indentNext = 0;
          return s === "---" ? "doc" : "stream";
        }
      }
      this.indentValue = yield* this.pushSpaces(false);
      if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
        this.indentNext = this.indentValue;
      return yield* this.parseBlockStart();
    }
    *parseBlockStart() {
      const [ch0, ch1] = this.peek(2);
      if (!ch1 && !this.atEnd)
        return this.setNext("block-start");
      if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
        const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
        this.indentNext = this.indentValue + 1;
        this.indentValue += n;
        return "block-start";
      }
      return "doc";
    }
    *parseDocument() {
      yield* this.pushSpaces(true);
      const line = this.getLine();
      if (line === null)
        return this.setNext("doc");
      let n = yield* this.pushIndicators();
      switch (line[n]) {
        case "#":
          yield* this.pushCount(line.length - n);
        case undefined:
          yield* this.pushNewline();
          return yield* this.parseLineStart();
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel = 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          return "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "doc";
        case '"':
        case "'":
          return yield* this.parseQuotedScalar();
        case "|":
        case ">":
          n += yield* this.parseBlockScalarHeader();
          n += yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - n);
          yield* this.pushNewline();
          return yield* this.parseBlockScalar();
        default:
          return yield* this.parsePlainScalar();
      }
    }
    *parseFlowCollection() {
      let nl, sp;
      let indent = -1;
      do {
        nl = yield* this.pushNewline();
        if (nl > 0) {
          sp = yield* this.pushSpaces(false);
          this.indentValue = indent = sp;
        } else {
          sp = 0;
        }
        sp += yield* this.pushSpaces(true);
      } while (nl + sp > 0);
      const line = this.getLine();
      if (line === null)
        return this.setNext("flow");
      if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
        const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
        if (!atFlowEndMarker) {
          this.flowLevel = 0;
          yield cst.FLOW_END;
          return yield* this.parseLineStart();
        }
      }
      let n = 0;
      while (line[n] === ",") {
        n += yield* this.pushCount(1);
        n += yield* this.pushSpaces(true);
        this.flowKey = false;
      }
      n += yield* this.pushIndicators();
      switch (line[n]) {
        case undefined:
          return "flow";
        case "#":
          yield* this.pushCount(line.length - n);
          return "flow";
        case "{":
        case "[":
          yield* this.pushCount(1);
          this.flowKey = false;
          this.flowLevel += 1;
          return "flow";
        case "}":
        case "]":
          yield* this.pushCount(1);
          this.flowKey = true;
          this.flowLevel -= 1;
          return this.flowLevel ? "flow" : "doc";
        case "*":
          yield* this.pushUntil(isNotAnchorChar);
          return "flow";
        case '"':
        case "'":
          this.flowKey = true;
          return yield* this.parseQuotedScalar();
        case ":": {
          const next = this.charAt(1);
          if (this.flowKey || isEmpty(next) || next === ",") {
            this.flowKey = false;
            yield* this.pushCount(1);
            yield* this.pushSpaces(true);
            return "flow";
          }
        }
        default:
          this.flowKey = false;
          return yield* this.parsePlainScalar();
      }
    }
    *parseQuotedScalar() {
      const quote = this.charAt(0);
      let end = this.buffer.indexOf(quote, this.pos + 1);
      if (quote === "'") {
        while (end !== -1 && this.buffer[end + 1] === "'")
          end = this.buffer.indexOf("'", end + 2);
      } else {
        while (end !== -1) {
          let n = 0;
          while (this.buffer[end - 1 - n] === "\\")
            n += 1;
          if (n % 2 === 0)
            break;
          end = this.buffer.indexOf('"', end + 1);
        }
      }
      const qb = this.buffer.substring(0, end);
      let nl = qb.indexOf(`
`, this.pos);
      if (nl !== -1) {
        while (nl !== -1) {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = qb.indexOf(`
`, cs);
        }
        if (nl !== -1) {
          end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
        }
      }
      if (end === -1) {
        if (!this.atEnd)
          return this.setNext("quoted-scalar");
        end = this.buffer.length;
      }
      yield* this.pushToIndex(end + 1, false);
      return this.flowLevel ? "flow" : "doc";
    }
    *parseBlockScalarHeader() {
      this.blockScalarIndent = -1;
      this.blockScalarKeep = false;
      let i = this.pos;
      while (true) {
        const ch = this.buffer[++i];
        if (ch === "+")
          this.blockScalarKeep = true;
        else if (ch > "0" && ch <= "9")
          this.blockScalarIndent = Number(ch) - 1;
        else if (ch !== "-")
          break;
      }
      return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
    }
    *parseBlockScalar() {
      let nl = this.pos - 1;
      let indent = 0;
      let ch;
      loop:
        for (let i = this.pos;ch = this.buffer[i]; ++i) {
          switch (ch) {
            case " ":
              indent += 1;
              break;
            case `
`:
              nl = i;
              indent = 0;
              break;
            case "\r": {
              const next = this.buffer[i + 1];
              if (!next && !this.atEnd)
                return this.setNext("block-scalar");
              if (next === `
`)
                break;
            }
            default:
              break loop;
          }
        }
      if (!ch && !this.atEnd)
        return this.setNext("block-scalar");
      if (indent >= this.indentNext) {
        if (this.blockScalarIndent === -1)
          this.indentNext = indent;
        else {
          this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
        }
        do {
          const cs = this.continueScalar(nl + 1);
          if (cs === -1)
            break;
          nl = this.buffer.indexOf(`
`, cs);
        } while (nl !== -1);
        if (nl === -1) {
          if (!this.atEnd)
            return this.setNext("block-scalar");
          nl = this.buffer.length;
        }
      }
      let i = nl + 1;
      ch = this.buffer[i];
      while (ch === " ")
        ch = this.buffer[++i];
      if (ch === "\t") {
        while (ch === "\t" || ch === " " || ch === "\r" || ch === `
`)
          ch = this.buffer[++i];
        nl = i - 1;
      } else if (!this.blockScalarKeep) {
        do {
          let i = nl - 1;
          let ch = this.buffer[i];
          if (ch === "\r")
            ch = this.buffer[--i];
          const lastChar = i;
          while (ch === " ")
            ch = this.buffer[--i];
          if (ch === `
` && i >= this.pos && i + 1 + indent > lastChar)
            nl = i;
          else
            break;
        } while (true);
      }
      yield cst.SCALAR;
      yield* this.pushToIndex(nl + 1, true);
      return yield* this.parseLineStart();
    }
    *parsePlainScalar() {
      const inFlow = this.flowLevel > 0;
      let end = this.pos - 1;
      let i = this.pos - 1;
      let ch;
      while (ch = this.buffer[++i]) {
        if (ch === ":") {
          const next = this.buffer[i + 1];
          if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
            break;
          end = i;
        } else if (isEmpty(ch)) {
          let next = this.buffer[i + 1];
          if (ch === "\r") {
            if (next === `
`) {
              i += 1;
              ch = `
`;
              next = this.buffer[i + 1];
            } else
              end = i;
          }
          if (next === "#" || inFlow && flowIndicatorChars.has(next))
            break;
          if (ch === `
`) {
            const cs = this.continueScalar(i + 1);
            if (cs === -1)
              break;
            i = Math.max(i, cs - 2);
          }
        } else {
          if (inFlow && flowIndicatorChars.has(ch))
            break;
          end = i;
        }
      }
      if (!ch && !this.atEnd)
        return this.setNext("plain-scalar");
      yield cst.SCALAR;
      yield* this.pushToIndex(end + 1, true);
      return inFlow ? "flow" : "doc";
    }
    *pushCount(n) {
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos += n;
        return n;
      }
      return 0;
    }
    *pushToIndex(i, allowEmpty) {
      const s = this.buffer.slice(this.pos, i);
      if (s) {
        yield s;
        this.pos += s.length;
        return s.length;
      } else if (allowEmpty)
        yield "";
      return 0;
    }
    *pushIndicators() {
      let n = 0;
      loop:
        while (true) {
          switch (this.charAt(0)) {
            case "!":
              n += yield* this.pushTag();
              n += yield* this.pushSpaces(true);
              continue loop;
            case "&":
              n += yield* this.pushUntil(isNotAnchorChar);
              n += yield* this.pushSpaces(true);
              continue loop;
            case "-":
            case "?":
            case ":": {
              const inFlow = this.flowLevel > 0;
              const ch1 = this.charAt(1);
              if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
                if (!inFlow)
                  this.indentNext = this.indentValue + 1;
                else if (this.flowKey)
                  this.flowKey = false;
                n += yield* this.pushCount(1);
                n += yield* this.pushSpaces(true);
                continue loop;
              }
            }
          }
          break loop;
        }
      return n;
    }
    *pushTag() {
      if (this.charAt(1) === "<") {
        let i = this.pos + 2;
        let ch = this.buffer[i];
        while (!isEmpty(ch) && ch !== ">")
          ch = this.buffer[++i];
        return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
      } else {
        let i = this.pos + 1;
        let ch = this.buffer[i];
        while (ch) {
          if (tagChars.has(ch))
            ch = this.buffer[++i];
          else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
            ch = this.buffer[i += 3];
          } else
            break;
        }
        return yield* this.pushToIndex(i, false);
      }
    }
    *pushNewline() {
      const ch = this.buffer[this.pos];
      if (ch === `
`)
        return yield* this.pushCount(1);
      else if (ch === "\r" && this.charAt(1) === `
`)
        return yield* this.pushCount(2);
      else
        return 0;
    }
    *pushSpaces(allowTabs) {
      let i = this.pos - 1;
      let ch;
      do {
        ch = this.buffer[++i];
      } while (ch === " " || allowTabs && ch === "\t");
      const n = i - this.pos;
      if (n > 0) {
        yield this.buffer.substr(this.pos, n);
        this.pos = i;
      }
      return n;
    }
    *pushUntil(test) {
      let i = this.pos;
      let ch = this.buffer[i];
      while (!test(ch))
        ch = this.buffer[++i];
      return yield* this.pushToIndex(i, false);
    }
  }
  exports.Lexer = Lexer;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/line-counter.js
var require_line_counter = __commonJS(function(exports) {
  class LineCounter {
    constructor() {
      this.lineStarts = [];
      this.addNewLine = (offset) => this.lineStarts.push(offset);
      this.linePos = (offset) => {
        let low = 0;
        let high = this.lineStarts.length;
        while (low < high) {
          const mid = low + high >> 1;
          if (this.lineStarts[mid] < offset)
            low = mid + 1;
          else
            high = mid;
        }
        if (this.lineStarts[low] === offset)
          return { line: low + 1, col: 1 };
        if (low === 0)
          return { line: 0, col: offset };
        const start = this.lineStarts[low - 1];
        return { line: low, col: offset - start + 1 };
      };
    }
  }
  exports.LineCounter = LineCounter;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/parse/parser.js
var require_parser = __commonJS(function(exports) {
  var node_process = __require("process");
  var cst = require_cst();
  var lexer = require_lexer();
  function includesToken(list, type) {
    for (let i = 0;i < list.length; ++i)
      if (list[i].type === type)
        return true;
    return false;
  }
  function findNonEmptyIndex(list) {
    for (let i = 0;i < list.length; ++i) {
      switch (list[i].type) {
        case "space":
        case "comment":
        case "newline":
          break;
        default:
          return i;
      }
    }
    return -1;
  }
  function isFlowToken(token) {
    switch (token?.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "flow-collection":
        return true;
      default:
        return false;
    }
  }
  function getPrevProps(parent) {
    switch (parent.type) {
      case "document":
        return parent.start;
      case "block-map": {
        const it = parent.items[parent.items.length - 1];
        return it.sep ?? it.start;
      }
      case "block-seq":
        return parent.items[parent.items.length - 1].start;
      default:
        return [];
    }
  }
  function getFirstKeyStartProps(prev) {
    if (prev.length === 0)
      return [];
    let i = prev.length;
    loop:
      while (--i >= 0) {
        switch (prev[i].type) {
          case "doc-start":
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
          case "newline":
            break loop;
        }
      }
    while (prev[++i]?.type === "space") {}
    return prev.splice(i, prev.length);
  }
  function arrayPushArray(target, source) {
    if (source.length < 1e5)
      Array.prototype.push.apply(target, source);
    else
      for (let i = 0;i < source.length; ++i)
        target.push(source[i]);
  }
  function fixFlowSeqItems(fc) {
    if (fc.start.type === "flow-seq-start") {
      for (const it of fc.items) {
        if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
          if (it.key)
            it.value = it.key;
          delete it.key;
          if (isFlowToken(it.value)) {
            if (it.value.end)
              arrayPushArray(it.value.end, it.sep);
            else
              it.value.end = it.sep;
          } else
            arrayPushArray(it.start, it.sep);
          delete it.sep;
        }
      }
    }
  }

  class Parser {
    constructor(onNewLine) {
      this.atNewLine = true;
      this.atScalar = false;
      this.indent = 0;
      this.offset = 0;
      this.onKeyLine = false;
      this.stack = [];
      this.source = "";
      this.type = "";
      this.lexer = new lexer.Lexer;
      this.onNewLine = onNewLine;
    }
    *parse(source, incomplete = false) {
      if (this.onNewLine && this.offset === 0)
        this.onNewLine(0);
      for (const lexeme of this.lexer.lex(source, incomplete))
        yield* this.next(lexeme);
      if (!incomplete)
        yield* this.end();
    }
    *next(source) {
      this.source = source;
      if (node_process.env.LOG_TOKENS)
        console.log("|", cst.prettyToken(source));
      if (this.atScalar) {
        this.atScalar = false;
        yield* this.step();
        this.offset += source.length;
        return;
      }
      const type = cst.tokenType(source);
      if (!type) {
        const message = `Not a YAML token: ${source}`;
        yield* this.pop({ type: "error", offset: this.offset, message, source });
        this.offset += source.length;
      } else if (type === "scalar") {
        this.atNewLine = false;
        this.atScalar = true;
        this.type = "scalar";
      } else {
        this.type = type;
        yield* this.step();
        switch (type) {
          case "newline":
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine)
              this.onNewLine(this.offset + source.length);
            break;
          case "space":
            if (this.atNewLine && source[0] === " ")
              this.indent += source.length;
            break;
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
            if (this.atNewLine)
              this.indent += source.length;
            break;
          case "doc-mode":
          case "flow-error-end":
            return;
          default:
            this.atNewLine = false;
        }
        this.offset += source.length;
      }
    }
    *end() {
      while (this.stack.length > 0)
        yield* this.pop();
    }
    get sourceToken() {
      const st = {
        type: this.type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
      return st;
    }
    *step() {
      const top = this.peek(1);
      if (this.type === "doc-end" && top?.type !== "doc-end") {
        while (this.stack.length > 0)
          yield* this.pop();
        this.stack.push({
          type: "doc-end",
          offset: this.offset,
          source: this.source
        });
        return;
      }
      if (!top)
        return yield* this.stream();
      switch (top.type) {
        case "document":
          return yield* this.document(top);
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return yield* this.scalar(top);
        case "block-scalar":
          return yield* this.blockScalar(top);
        case "block-map":
          return yield* this.blockMap(top);
        case "block-seq":
          return yield* this.blockSequence(top);
        case "flow-collection":
          return yield* this.flowCollection(top);
        case "doc-end":
          return yield* this.documentEnd(top);
      }
      yield* this.pop();
    }
    peek(n) {
      return this.stack[this.stack.length - n];
    }
    *pop(error) {
      const token = error ?? this.stack.pop();
      if (!token) {
        const message = "Tried to pop an empty stack";
        yield { type: "error", offset: this.offset, source: "", message };
      } else if (this.stack.length === 0) {
        yield token;
      } else {
        const top = this.peek(1);
        if (token.type === "block-scalar") {
          token.indent = "indent" in top ? top.indent : 0;
        } else if (token.type === "flow-collection" && top.type === "document") {
          token.indent = 0;
        }
        if (token.type === "flow-collection")
          fixFlowSeqItems(token);
        switch (top.type) {
          case "document":
            top.value = token;
            break;
          case "block-scalar":
            top.props.push(token);
            break;
          case "block-map": {
            const it = top.items[top.items.length - 1];
            if (it.value) {
              top.items.push({ start: [], key: token, sep: [] });
              this.onKeyLine = true;
              return;
            } else if (it.sep) {
              it.value = token;
            } else {
              Object.assign(it, { key: token, sep: [] });
              this.onKeyLine = !it.explicitKey;
              return;
            }
            break;
          }
          case "block-seq": {
            const it = top.items[top.items.length - 1];
            if (it.value)
              top.items.push({ start: [], value: token });
            else
              it.value = token;
            break;
          }
          case "flow-collection": {
            const it = top.items[top.items.length - 1];
            if (!it || it.value)
              top.items.push({ start: [], key: token, sep: [] });
            else if (it.sep)
              it.value = token;
            else
              Object.assign(it, { key: token, sep: [] });
            return;
          }
          default:
            yield* this.pop();
            yield* this.pop(token);
        }
        if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
          const last = token.items[token.items.length - 1];
          if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
            if (top.type === "document")
              top.end = last.start;
            else
              top.items.push({ start: last.start });
            token.items.splice(-1, 1);
          }
        }
      }
    }
    *stream() {
      switch (this.type) {
        case "directive-line":
          yield { type: "directive", offset: this.offset, source: this.source };
          return;
        case "byte-order-mark":
        case "space":
        case "comment":
        case "newline":
          yield this.sourceToken;
          return;
        case "doc-mode":
        case "doc-start": {
          const doc = {
            type: "document",
            offset: this.offset,
            start: []
          };
          if (this.type === "doc-start")
            doc.start.push(this.sourceToken);
          this.stack.push(doc);
          return;
        }
      }
      yield {
        type: "error",
        offset: this.offset,
        message: `Unexpected ${this.type} token in YAML stream`,
        source: this.source
      };
    }
    *document(doc) {
      if (doc.value)
        return yield* this.lineEnd(doc);
      switch (this.type) {
        case "doc-start": {
          if (findNonEmptyIndex(doc.start) !== -1) {
            yield* this.pop();
            yield* this.step();
          } else
            doc.start.push(this.sourceToken);
          return;
        }
        case "anchor":
        case "tag":
        case "space":
        case "comment":
        case "newline":
          doc.start.push(this.sourceToken);
          return;
      }
      const bv = this.startBlockValue(doc);
      if (bv)
        this.stack.push(bv);
      else {
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML document`,
          source: this.source
        };
      }
    }
    *scalar(scalar) {
      if (this.type === "map-value-ind") {
        const prev = getPrevProps(this.peek(2));
        const start = getFirstKeyStartProps(prev);
        let sep;
        if (scalar.end) {
          sep = scalar.end;
          sep.push(this.sourceToken);
          delete scalar.end;
        } else
          sep = [this.sourceToken];
        const map = {
          type: "block-map",
          offset: scalar.offset,
          indent: scalar.indent,
          items: [{ start, key: scalar, sep }]
        };
        this.onKeyLine = true;
        this.stack[this.stack.length - 1] = map;
      } else
        yield* this.lineEnd(scalar);
    }
    *blockScalar(scalar) {
      switch (this.type) {
        case "space":
        case "comment":
        case "newline":
          scalar.props.push(this.sourceToken);
          return;
        case "scalar":
          scalar.source = this.source;
          this.atNewLine = true;
          this.indent = 0;
          if (this.onNewLine) {
            let nl = this.source.indexOf(`
`) + 1;
            while (nl !== 0) {
              this.onNewLine(this.offset + nl);
              nl = this.source.indexOf(`
`, nl) + 1;
            }
          }
          yield* this.pop();
          break;
        default:
          yield* this.pop();
          yield* this.step();
      }
    }
    *blockMap(map) {
      const it = map.items[map.items.length - 1];
      switch (this.type) {
        case "newline":
          this.onKeyLine = false;
          if (it.value) {
            const end = "end" in it.value ? it.value.end : undefined;
            const last = Array.isArray(end) ? end[end.length - 1] : undefined;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              map.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            it.start.push(this.sourceToken);
          }
          return;
        case "space":
        case "comment":
          if (it.value) {
            map.items.push({ start: [this.sourceToken] });
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            if (this.atIndentedComment(it.start, map.indent)) {
              const prev = map.items[map.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                map.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
      }
      if (this.indent >= map.indent) {
        const atMapIndent = !this.onKeyLine && this.indent === map.indent;
        const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
        let start = [];
        if (atNextItem && it.sep && !it.value) {
          const nl = [];
          for (let i = 0;i < it.sep.length; ++i) {
            const st = it.sep[i];
            switch (st.type) {
              case "newline":
                nl.push(i);
                break;
              case "space":
                break;
              case "comment":
                if (st.indent > map.indent)
                  nl.length = 0;
                break;
              default:
                nl.length = 0;
            }
          }
          if (nl.length >= 2)
            start = it.sep.splice(nl[1]);
        }
        switch (this.type) {
          case "anchor":
          case "tag":
            if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map.items.push({ start });
              this.onKeyLine = true;
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "explicit-key-ind":
            if (!it.sep && !it.explicitKey) {
              it.start.push(this.sourceToken);
              it.explicitKey = true;
            } else if (atNextItem || it.value) {
              start.push(this.sourceToken);
              map.items.push({ start, explicitKey: true });
            } else {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: [this.sourceToken], explicitKey: true }]
              });
            }
            this.onKeyLine = true;
            return;
          case "map-value-ind":
            if (it.explicitKey) {
              if (!it.sep) {
                if (includesToken(it.start, "newline")) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else {
                  const start = getFirstKeyStartProps(it.start);
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start, key: null, sep: [this.sourceToken] }]
                  });
                }
              } else if (it.value) {
                map.items.push({ start: [], key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, key: null, sep: [this.sourceToken] }]
                });
              } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                const start = getFirstKeyStartProps(it.start);
                const key = it.key;
                const sep = it.sep;
                sep.push(this.sourceToken);
                delete it.key;
                delete it.sep;
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start, key, sep }]
                });
              } else if (start.length > 0) {
                it.sep = it.sep.concat(start, this.sourceToken);
              } else {
                it.sep.push(this.sourceToken);
              }
            } else {
              if (!it.sep) {
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              } else if (it.value || atNextItem) {
                map.items.push({ start, key: null, sep: [this.sourceToken] });
              } else if (includesToken(it.sep, "map-value-ind")) {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [], key: null, sep: [this.sourceToken] }]
                });
              } else {
                it.sep.push(this.sourceToken);
              }
            }
            this.onKeyLine = true;
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (atNextItem || it.value) {
              map.items.push({ start, key: fs, sep: [] });
              this.onKeyLine = true;
            } else if (it.sep) {
              this.stack.push(fs);
            } else {
              Object.assign(it, { key: fs, sep: [] });
              this.onKeyLine = true;
            }
            return;
          }
          default: {
            const bv = this.startBlockValue(map);
            if (bv) {
              if (bv.type === "block-seq") {
                if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                  yield* this.pop({
                    type: "error",
                    offset: this.offset,
                    message: "Unexpected block-seq-ind on same line with key",
                    source: this.source
                  });
                  return;
                }
              } else if (atMapIndent) {
                map.items.push({ start });
              }
              this.stack.push(bv);
              return;
            }
          }
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *blockSequence(seq) {
      const it = seq.items[seq.items.length - 1];
      switch (this.type) {
        case "newline":
          if (it.value) {
            const end = "end" in it.value ? it.value.end : undefined;
            const last = Array.isArray(end) ? end[end.length - 1] : undefined;
            if (last?.type === "comment")
              end?.push(this.sourceToken);
            else
              seq.items.push({ start: [this.sourceToken] });
          } else
            it.start.push(this.sourceToken);
          return;
        case "space":
        case "comment":
          if (it.value)
            seq.items.push({ start: [this.sourceToken] });
          else {
            if (this.atIndentedComment(it.start, seq.indent)) {
              const prev = seq.items[seq.items.length - 2];
              const end = prev?.value?.end;
              if (Array.isArray(end)) {
                arrayPushArray(end, it.start);
                end.push(this.sourceToken);
                seq.items.pop();
                return;
              }
            }
            it.start.push(this.sourceToken);
          }
          return;
        case "anchor":
        case "tag":
          if (it.value || this.indent <= seq.indent)
            break;
          it.start.push(this.sourceToken);
          return;
        case "seq-item-ind":
          if (this.indent !== seq.indent)
            break;
          if (it.value || includesToken(it.start, "seq-item-ind"))
            seq.items.push({ start: [this.sourceToken] });
          else
            it.start.push(this.sourceToken);
          return;
      }
      if (this.indent > seq.indent) {
        const bv = this.startBlockValue(seq);
        if (bv) {
          this.stack.push(bv);
          return;
        }
      }
      yield* this.pop();
      yield* this.step();
    }
    *flowCollection(fc) {
      const it = fc.items[fc.items.length - 1];
      if (this.type === "flow-error-end") {
        let top;
        do {
          yield* this.pop();
          top = this.peek(1);
        } while (top?.type === "flow-collection");
      } else if (fc.end.length === 0) {
        switch (this.type) {
          case "comma":
          case "explicit-key-ind":
            if (!it || it.sep)
              fc.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
          case "map-value-ind":
            if (!it || it.value)
              fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              Object.assign(it, { key: null, sep: [this.sourceToken] });
            return;
          case "space":
          case "comment":
          case "newline":
          case "anchor":
          case "tag":
            if (!it || it.value)
              fc.items.push({ start: [this.sourceToken] });
            else if (it.sep)
              it.sep.push(this.sourceToken);
            else
              it.start.push(this.sourceToken);
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            const fs = this.flowScalar(this.type);
            if (!it || it.value)
              fc.items.push({ start: [], key: fs, sep: [] });
            else if (it.sep)
              this.stack.push(fs);
            else
              Object.assign(it, { key: fs, sep: [] });
            return;
          }
          case "flow-map-end":
          case "flow-seq-end":
            fc.end.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(fc);
        if (bv)
          this.stack.push(bv);
        else {
          yield* this.pop();
          yield* this.step();
        }
      } else {
        const parent = this.peek(2);
        if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
          yield* this.pop();
          yield* this.step();
        } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          fixFlowSeqItems(fc);
          const sep = fc.end.splice(1, fc.end.length);
          sep.push(this.sourceToken);
          const map = {
            type: "block-map",
            offset: fc.offset,
            indent: fc.indent,
            items: [{ start, key: fc, sep }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map;
        } else {
          yield* this.lineEnd(fc);
        }
      }
    }
    flowScalar(type) {
      if (this.onNewLine) {
        let nl = this.source.indexOf(`
`) + 1;
        while (nl !== 0) {
          this.onNewLine(this.offset + nl);
          nl = this.source.indexOf(`
`, nl) + 1;
        }
      }
      return {
        type,
        offset: this.offset,
        indent: this.indent,
        source: this.source
      };
    }
    startBlockValue(parent) {
      switch (this.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return this.flowScalar(this.type);
        case "block-scalar-header":
          return {
            type: "block-scalar",
            offset: this.offset,
            indent: this.indent,
            props: [this.sourceToken],
            source: ""
          };
        case "flow-map-start":
        case "flow-seq-start":
          return {
            type: "flow-collection",
            offset: this.offset,
            indent: this.indent,
            start: this.sourceToken,
            items: [],
            end: []
          };
        case "seq-item-ind":
          return {
            type: "block-seq",
            offset: this.offset,
            indent: this.indent,
            items: [{ start: [this.sourceToken] }]
          };
        case "explicit-key-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          start.push(this.sourceToken);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, explicitKey: true }]
          };
        }
        case "map-value-ind": {
          this.onKeyLine = true;
          const prev = getPrevProps(parent);
          const start = getFirstKeyStartProps(prev);
          return {
            type: "block-map",
            offset: this.offset,
            indent: this.indent,
            items: [{ start, key: null, sep: [this.sourceToken] }]
          };
        }
      }
      return null;
    }
    atIndentedComment(start, indent) {
      if (this.type !== "comment")
        return false;
      if (this.indent <= indent)
        return false;
      return start.every((st) => st.type === "newline" || st.type === "space");
    }
    *documentEnd(docEnd) {
      if (this.type !== "doc-mode") {
        if (docEnd.end)
          docEnd.end.push(this.sourceToken);
        else
          docEnd.end = [this.sourceToken];
        if (this.type === "newline")
          yield* this.pop();
      }
    }
    *lineEnd(token) {
      switch (this.type) {
        case "comma":
        case "doc-start":
        case "doc-end":
        case "flow-seq-end":
        case "flow-map-end":
        case "map-value-ind":
          yield* this.pop();
          yield* this.step();
          break;
        case "newline":
          this.onKeyLine = false;
        case "space":
        case "comment":
        default:
          if (token.end)
            token.end.push(this.sourceToken);
          else
            token.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
      }
    }
  }
  exports.Parser = Parser;
});

// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/public-api.js
var require_public_api = __commonJS(function(exports) {
  var composer = require_composer();
  var Document = require_Document();
  var errors = require_errors();
  var log = require_log();
  var identity = require_identity();
  var lineCounter = require_line_counter();
  var parser = require_parser();
  function parseOptions(options) {
    const prettyErrors = options.prettyErrors !== false;
    const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter.LineCounter || null;
    return { lineCounter: lineCounter$1, prettyErrors };
  }
  function parseAllDocuments(source, options = {}) {
    const { lineCounter, prettyErrors } = parseOptions(options);
    const parser$1 = new parser.Parser(lineCounter?.addNewLine);
    const composer$1 = new composer.Composer(options);
    const docs = Array.from(composer$1.compose(parser$1.parse(source)));
    if (prettyErrors && lineCounter)
      for (const doc of docs) {
        doc.errors.forEach(errors.prettifyError(source, lineCounter));
        doc.warnings.forEach(errors.prettifyError(source, lineCounter));
      }
    if (docs.length > 0)
      return docs;
    return Object.assign([], { empty: true }, composer$1.streamInfo());
  }
  function parseDocument(source, options = {}) {
    const { lineCounter, prettyErrors } = parseOptions(options);
    const parser$1 = new parser.Parser(lineCounter?.addNewLine);
    const composer$1 = new composer.Composer(options);
    let doc = null;
    for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
      if (!doc)
        doc = _doc;
      else if (doc.options.logLevel !== "silent") {
        doc.errors.push(new errors.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
        break;
      }
    }
    if (prettyErrors && lineCounter) {
      doc.errors.forEach(errors.prettifyError(source, lineCounter));
      doc.warnings.forEach(errors.prettifyError(source, lineCounter));
    }
    return doc;
  }
  function parse(src, reviver, options) {
    let _reviver = undefined;
    if (typeof reviver === "function") {
      _reviver = reviver;
    } else if (options === undefined && reviver && typeof reviver === "object") {
      options = reviver;
    }
    const doc = parseDocument(src, options);
    if (!doc)
      return null;
    doc.warnings.forEach((warning) => log.warn(doc.options.logLevel, warning));
    if (doc.errors.length > 0) {
      if (doc.options.logLevel !== "silent")
        throw doc.errors[0];
      else
        doc.errors = [];
    }
    return doc.toJS(Object.assign({ reviver: _reviver }, options));
  }
  function stringify(value, replacer, options) {
    let _replacer = null;
    if (typeof replacer === "function" || Array.isArray(replacer)) {
      _replacer = replacer;
    } else if (options === undefined && replacer) {
      options = replacer;
    }
    if (typeof options === "string")
      options = options.length;
    if (typeof options === "number") {
      const indent = Math.round(options);
      options = indent < 1 ? undefined : indent > 8 ? { indent: 8 } : { indent };
    }
    if (value === undefined) {
      const { keepUndefined } = options ?? replacer ?? {};
      if (!keepUndefined)
        return;
    }
    if (identity.isDocument(value) && !_replacer)
      return value.toString(options);
    return new Document.Document(value, _replacer, options).toString(options);
  }
  exports.parse = parse;
  exports.parseAllDocuments = parseAllDocuments;
  exports.parseDocument = parseDocument;
  exports.stringify = stringify;
});

// packages/action/src/main.ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve as resolve2, sep } from "node:path";

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/metrics.mjs
var Metrics = {
  assign: 0,
  create: 0,
  clone: 0,
  discard: 0,
  update: 0
};

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/guard/unicode/unicode.mjs
function CodePointCount(value) {
  let result = 0, index = 0, prev = 0;
  while (index < value.length) {
    const next = value.charCodeAt(index++) >> 10;
    result += +((prev << 8 | next) !== 13879);
    prev = next;
  }
  return result;
}
function IsMaxLength(value, maxLength) {
  return value.length <= maxLength || value.length <= maxLength << 1 && CodePointCount(value) <= maxLength;
}
function IsMinLength(value, minLength) {
  return value.length >= minLength << 1 || value.length >= minLength && CodePointCount(value) >= minLength;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/guard/guard.mjs
function IsArray(value) {
  return Array.isArray(value);
}
function IsBigInt(value) {
  return IsEqual(typeof value, "bigint");
}
function IsBoolean(value) {
  return IsEqual(typeof value, "boolean");
}
function IsConstructor(value) {
  if (IsUndefined(value) || !IsFunction(value))
    return false;
  const result = Function.prototype.toString.call(value);
  if (/^class\s/.test(result))
    return true;
  if (/\[native code\]/.test(result))
    return true;
  return false;
}
function IsFunction(value) {
  return IsEqual(typeof value, "function");
}
function IsInteger(value) {
  return Number.isInteger(value);
}
function IsNull(value) {
  return IsEqual(value, null);
}
function IsNumber(value) {
  return Number.isFinite(value);
}
function IsObjectNotArray(value) {
  return IsObject(value) && !IsArray(value);
}
function IsObject(value) {
  return IsEqual(typeof value, "object") && !IsNull(value);
}
function IsString(value) {
  return IsEqual(typeof value, "string");
}
function IsSymbol(value) {
  return IsEqual(typeof value, "symbol");
}
function IsUndefined(value) {
  return IsEqual(value, undefined);
}
function IsEqual(left, right) {
  return left === right;
}
function IsGreaterThan(left, right) {
  return left > right;
}
function IsLessThan(left, right) {
  return left < right;
}
function IsLessEqualThan(left, right) {
  return left <= right;
}
function IsGreaterEqualThan(left, right) {
  return left >= right;
}
function IsMultipleOf(dividend, divisor) {
  if (IsBigInt(dividend) || IsBigInt(divisor)) {
    return BigInt(dividend) % BigInt(divisor) === 0n;
  }
  const tolerance = 0.0000000001;
  if (!IsNumber(dividend))
    return true;
  if (IsInteger(dividend) && 1 / divisor % 1 === 0)
    return true;
  const mod = dividend % divisor;
  return Math.min(Math.abs(mod), Math.abs(mod - divisor), Math.abs(mod + divisor)) < tolerance;
}
function IsClassInstance(value) {
  if (!IsObject(value))
    return false;
  const proto = globalThis.Object.getPrototypeOf(value);
  if (IsNull(proto))
    return false;
  return IsEqual(typeof proto.constructor, "function") && !(IsEqual(proto.constructor, globalThis.Object) || IsEqual(proto.constructor.name, "Object"));
}
function IsValueLike(value) {
  return IsBigInt(value) || IsBoolean(value) || IsNull(value) || IsNumber(value) || IsString(value) || IsUndefined(value);
}
function IsMaxLength2(value, maxLength) {
  return IsMaxLength(value, maxLength);
}
function IsMinLength2(value, minLength) {
  return IsMinLength(value, minLength);
}
function Every(value, offset, callback) {
  return value.every((item, index) => index < offset || callback(item, index));
}
function EveryAll(value, offset, callback) {
  let result = true;
  value.forEach((item, index) => {
    if (index >= offset && !callback(item, index))
      result = false;
  });
  return result;
}
function Some(value, callback) {
  return value.some((value, index) => callback(value, index));
}
function SomeAll(value, callback) {
  let result = false;
  value.forEach((item, index) => {
    if (callback(item, index))
      result = true;
  });
  return result;
}
function Counted(value, callback) {
  return value.reduce((result, value, index) => callback(value, index) ? ++result : result, 0);
}
function ShiftLeft(array, true_, false_) {
  return IsEqual(array.length, 0) ? false_() : true_(array[0], array.slice(1));
}
function IsUnsafePropertyKey(key) {
  return IsEqual(key, "__proto__") || IsEqual(key, "constructor") || IsEqual(key, "prototype");
}
function HasPropertyKey(value, key) {
  return IsUnsafePropertyKey(key) ? Object.prototype.hasOwnProperty.call(value, key) : (key in value);
}
function EntriesRegExp(value) {
  return Keys(value).map((key) => [new RegExp(`^${key}$`), value[key]]);
}
function Entries(value) {
  return Object.entries(value);
}
function Keys(value) {
  return Object.getOwnPropertyNames(value);
}
function Symbols(value) {
  return Object.getOwnPropertySymbols(value);
}
function Values(value) {
  return Object.values(value);
}
function DeepEqualObject(left, right) {
  if (!IsObject(right))
    return false;
  const keys = Keys(left);
  return IsEqual(keys.length, Keys(right).length) && keys.every((key) => IsDeepEqual(left[key], right[key]));
}
function DeepEqualArray(left, right) {
  return IsArray(right) && IsEqual(left.length, right.length) && left.every((_, index) => IsDeepEqual(left[index], right[index]));
}
function IsDeepEqual(left, right) {
  return IsArray(left) ? DeepEqualArray(left, right) : IsObject(left) ? DeepEqualObject(left, right) : IsEqual(left, right);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/guard/globals.mjs
function IsBoolean2(value) {
  return value instanceof Boolean;
}
function IsNumber2(value) {
  return value instanceof Number;
}
function IsString2(value) {
  return value instanceof String;
}
function IsTypeArray(value) {
  return globalThis.ArrayBuffer.isView(value);
}
function IsRegExp(value) {
  return value instanceof globalThis.RegExp;
}
function IsDate(value) {
  return value instanceof globalThis.Date;
}
function IsSet(value) {
  return value instanceof globalThis.Set;
}
function IsMap(value) {
  return value instanceof globalThis.Map;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/settings/settings.mjs
var settings = {
  immutableTypes: false,
  maxErrors: 8,
  maxParseErrors: 1,
  maxInstantiationCount: 128,
  useAcceleration: true,
  exactOptionalPropertyTypes: false,
  enumerableKind: false,
  correctiveParse: false,
  unionPrioritySort: true
};
function Get() {
  return settings;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/keys.mjs
function Keys2(value) {
  return [...Keys(value), ...Symbols(value)];
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/finalize.mjs
function Freeze(value, seen) {
  if (seen.has(value))
    return;
  seen.add(value);
  for (const key of Keys2(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor))
      continue;
    if (IsObject(descriptor.value))
      Freeze(descriptor.value, seen);
  }
  Object.freeze(value);
}
function Finalize(value) {
  if (!Get().immutableTypes)
    return value;
  Freeze(value, new WeakSet);
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/assign.mjs
function Assign(left, right) {
  Metrics.assign += 1;
  const result = {}, rightKeys = Keys2(right), leftKeys = Keys2(left);
  for (const key of leftKeys) {
    if (rightKeys.includes(key))
      continue;
    Object.defineProperty(result, key, Object.getOwnPropertyDescriptor(left, key));
  }
  for (const key of rightKeys) {
    Object.defineProperty(result, key, Object.getOwnPropertyDescriptor(right, key));
  }
  return Finalize(result);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/create.mjs
function WithEnumerable(left, right) {
  return { ...left, ...right };
}
function WithHidden(left, right) {
  for (const key of Object.keys(right)) {
    Object.defineProperty(left, key, {
      configurable: true,
      writable: true,
      enumerable: false,
      value: right[key]
    });
  }
  return left;
}
function Create(hidden, enumerable, options = {}) {
  Metrics.create += 1;
  const withEnumerable = WithEnumerable(enumerable, options);
  const withHidden = Get().enumerableKind ? WithEnumerable(withEnumerable, hidden) : WithHidden(withEnumerable, hidden);
  return Finalize(withHidden);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/discard.mjs
function Discard(value, propertyKeys) {
  Metrics.discard += 1;
  const result = {};
  for (const key of Keys2(value)) {
    if (propertyKeys.includes(key))
      continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    Object.defineProperty(result, key, descriptor);
  }
  return Finalize(result);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/update.mjs
function WithCurrent(current, hiddenKeys, enumerableKeys, result) {
  for (const key of Keys2(current)) {
    if (IsUnsafePropertyKey(key) || hiddenKeys.includes(key) || enumerableKeys.includes(key))
      continue;
    const descriptor = Object.getOwnPropertyDescriptor(current, key);
    Object.defineProperty(result, key, descriptor);
  }
}
function WithHidden2(hidden, keys, result) {
  const enumerableKind = Get().enumerableKind;
  for (const key of keys) {
    if (IsUnsafePropertyKey(key))
      continue;
    Object.defineProperty(result, key, {
      configurable: true,
      writable: true,
      enumerable: enumerableKind,
      value: hidden[key]
    });
  }
}
function WithEnumerable2(enumerable, keys, result) {
  for (const key of keys) {
    if (IsUnsafePropertyKey(key))
      continue;
    Object.defineProperty(result, key, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: enumerable[key]
    });
  }
}
function Update(current, hidden, enumerable) {
  Metrics.update += 1;
  const result = {}, hiddenKeys = Keys2(hidden), enumerableKeys = Keys2(enumerable);
  WithCurrent(current, hiddenKeys, enumerableKeys, result);
  WithHidden2(hidden, hiddenKeys, result);
  WithEnumerable2(enumerable, enumerableKeys, result);
  return Finalize(result);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/schema.mjs
function IsKind(value, kind) {
  return IsObject(value) && HasPropertyKey(value, "~kind") && IsEqual(value["~kind"], kind);
}
function IsSchema(value) {
  return IsObject(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/deferred.mjs
function Deferred(action, parameters, options) {
  return Create({ "~kind": "Deferred" }, { type: "deferred", action, parameters, options }, {});
}
function IsDeferred(value) {
  return IsKind(value, "Deferred");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly/instantiate_add.mjs
function AddReadonlyAction(type, options) {
  const result = Update(type, { "~readonly": true }, options);
  return result;
}
function AddReadonlyInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return AddReadonlyAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/optional/instantiate_add.mjs
function AddOptionalAction(type, options) {
  const result = Update(type, { "~optional": true }, options);
  return result;
}
function AddOptionalInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return AddOptionalAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/array.mjs
function _Array_(items, options) {
  return Create({ "~kind": "Array" }, { type: "array", items }, options);
}
function IsArray2(value) {
  return IsKind(value, "Array");
}
function ArrayOptions(type) {
  return Discard(type, ["~kind", "type", "items"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/constructor.mjs
function Constructor(parameters, instanceType, options = {}) {
  return Create({ "~kind": "Constructor" }, { type: "constructor", parameters, instanceType }, options);
}
function IsConstructor2(value) {
  return IsKind(value, "Constructor");
}
function ConstructorOptions(type) {
  return Discard(type, ["~kind", "type", "parameters", "instanceType"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/function.mjs
function _Function_(parameters, returnType, options = {}) {
  return Create({ ["~kind"]: "Function" }, { type: "function", parameters, returnType }, options);
}
function IsFunction2(value) {
  return IsKind(value, "Function");
}
function FunctionOptions(type) {
  return Discard(type, ["~kind", "type", "parameters", "returnType"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/ref.mjs
function Ref(ref, options) {
  return Create({ ["~kind"]: "Ref" }, { $ref: ref }, options);
}
function IsRef(value) {
  return IsKind(value, "Ref");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/generic.mjs
function Generic(parameters, expression) {
  return Create({ "~kind": "Generic" }, { type: "generic", parameters, expression });
}
function IsGeneric(value) {
  return IsKind(value, "Generic");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/any.mjs
function Any(options) {
  return Create({ ["~kind"]: "Any" }, {}, options);
}
function IsAny(value) {
  return IsKind(value, "Any");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/never.mjs
var NeverPattern = "(?!)";
function Never(options) {
  return Create({ "~kind": "Never" }, { not: {} }, options);
}
function IsNever(value) {
  return IsKind(value, "Never");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/_add_optional.mjs
function AddOptional(type, options = {}) {
  return AddOptionalAction(type, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/_optional.mjs
function Optional(type) {
  return AddOptional(type);
}
function IsOptional(value) {
  return IsSchema(value) && HasPropertyKey(value, "~optional");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/properties.mjs
function RequiredArray(properties) {
  return Keys(properties).filter((key) => !IsOptional(properties[key]));
}
function PropertyKeys(properties) {
  return Keys(properties);
}
function PropertyValues(properties) {
  return Values(properties);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/object.mjs
function _Object_(properties, options = {}) {
  const requiredKeys = RequiredArray(properties);
  const required = requiredKeys.length > 0 ? { required: requiredKeys } : {};
  return Create({ "~kind": "Object" }, { type: "object", ...required, properties }, options);
}
function IsObject2(value) {
  return IsKind(value, "Object");
}
function ObjectOptions(type) {
  return Discard(type, ["~kind", "type", "properties", "required"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/unknown.mjs
function Unknown(options) {
  return Create({ ["~kind"]: "Unknown" }, {}, options);
}
function IsUnknown(value) {
  return IsKind(value, "Unknown");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/cyclic.mjs
function Cyclic($defs, $ref, options) {
  const defs = Keys($defs).reduce((result, key) => {
    return { ...result, [key]: Update($defs[key], {}, { $id: key }) };
  }, {});
  return Create({ ["~kind"]: "Cyclic" }, { $defs: defs, $ref }, options);
}
function IsCyclic(value) {
  return IsKind(value, "Cyclic");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/unsafe.mjs
function IsUnsafe(value) {
  return IsObjectNotArray(value) && HasPropertyKey(value, "~unsafe") && IsNull(value["~unsafe"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/arguments/arguments.mjs
function Match(args, match) {
  return match[args.length]?.(...args) ?? (() => {
    throw Error("Invalid Arguments");
  })();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/infer.mjs
function IsInfer(value) {
  return IsKind(value, "Infer");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/dependent.mjs
function Dependent(if_, then_, else_, options = {}) {
  return Create({ "~kind": "Dependent" }, { if: if_, then: then_, else: else_ }, options);
}
function IsDependent(value) {
  return IsKind(value, "Dependent");
}
function DependentOptions(type) {
  return Discard(type, ["~kind", "if", "then", "else"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/enum/typescript_enum_to_enum_values.mjs
function IsTypeScriptEnumLike(value) {
  return IsObjectNotArray(value);
}
function TypeScriptEnumToEnumValues(type) {
  const keys = Keys(type).filter((key) => isNaN(key));
  return keys.reduce((result, key) => [...result, type[key]], []);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/enum.mjs
function Enum(value, options) {
  const values = IsTypeScriptEnumLike(value) ? TypeScriptEnumToEnumValues(value) : value;
  return Create({ "~kind": "Enum" }, { enum: values }, options);
}
function IsEnum(value) {
  return IsKind(value, "Enum");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/intersect.mjs
function Intersect(types, options = {}) {
  return Create({ "~kind": "Intersect" }, { allOf: types }, options);
}
function IsIntersect(value) {
  return IsKind(value, "Intersect");
}
function IntersectOptions(type) {
  return Discard(type, ["~kind", "allOf"]);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/unreachable/unreachable.mjs
function Unreachable() {
  throw new Error("Unreachable");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/hashing/hash.mjs
function InstanceKeys(value) {
  const propertyKeys = new Set;
  let current = value;
  while (current && current !== Object.prototype) {
    for (const key of Reflect.ownKeys(current)) {
      if (key !== "constructor" && typeof key !== "symbol")
        propertyKeys.add(key);
    }
    current = Object.getPrototypeOf(current);
  }
  return [...propertyKeys];
}
function IsIEEE754(value) {
  return typeof value === "number";
}
var ByteMarker = {
  Array: 0,
  BigInt: 1,
  Boolean: 2,
  Date: 3,
  Constructor: 4,
  Function: 5,
  Null: 6,
  Number: 7,
  Object: 8,
  RegExp: 9,
  String: 10,
  Symbol: 11,
  TypeArray: 12,
  Undefined: 13
};
var A0 = 8997;
var A1 = 33826;
var A2 = 40164;
var A3 = 52210;
var F64 = new Float64Array(1);
var F64In = new DataView(F64.buffer);
var F64Out = new Uint8Array(F64.buffer);
function FNV1A64_OP(byte) {
  const L0 = A0 ^ byte;
  const T0 = L0 * 435;
  const T1 = A1 * 435 + (T0 >>> 16);
  const T2 = A2 * 435 + (T1 >>> 16) + (L0 << 8);
  const T3 = A3 * 435 + (T2 >>> 16) + (A1 << 8);
  A0 = T0 & 65535;
  A1 = T1 & 65535;
  A2 = T2 & 65535;
  A3 = T3 & 65535;
}
function FromArray(value) {
  FNV1A64_OP(ByteMarker.Array);
  for (const item of value) {
    FromValue(item);
  }
}
function FromBigInt(value) {
  FNV1A64_OP(ByteMarker.BigInt);
  F64In.setBigInt64(0, value);
  for (const byte of F64Out) {
    FNV1A64_OP(byte);
  }
}
function FromBoolean(value) {
  FNV1A64_OP(ByteMarker.Boolean);
  FNV1A64_OP(value ? 1 : 0);
}
function FromConstructor(value) {
  FNV1A64_OP(ByteMarker.Constructor);
  FromValue(value.toString());
}
function FromDate(value) {
  FNV1A64_OP(ByteMarker.Date);
  FromValue(value.getTime());
}
function FromFunction(value) {
  FNV1A64_OP(ByteMarker.Function);
  FromValue(value.toString());
}
function FromNull(_value) {
  FNV1A64_OP(ByteMarker.Null);
}
function FromNumber(value) {
  FNV1A64_OP(ByteMarker.Number);
  F64In.setFloat64(0, value, true);
  for (const byte of F64Out) {
    FNV1A64_OP(byte);
  }
}
function FromObject(value) {
  FNV1A64_OP(ByteMarker.Object);
  for (const key of InstanceKeys(value).sort()) {
    FromValue(key);
    FromValue(value[key]);
  }
}
function FromRegExp(value) {
  FNV1A64_OP(ByteMarker.RegExp);
  FromString(value.toString());
}
var encoder = new TextEncoder;
function FromString(value) {
  FNV1A64_OP(ByteMarker.String);
  for (let i = 0;i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 127) {
      for (const byte of encoder.encode(value.slice(i))) {
        FNV1A64_OP(byte);
      }
      return;
    }
    FNV1A64_OP(code);
  }
}
function FromSymbol(value) {
  FNV1A64_OP(ByteMarker.Symbol);
  FromValue(value.toString());
}
function FromTypeArray(value) {
  FNV1A64_OP(ByteMarker.TypeArray);
  const buffer = new Uint8Array(value.buffer);
  for (let i = 0;i < buffer.length; i++) {
    FNV1A64_OP(buffer[i]);
  }
}
function FromUndefined(_value) {
  return FNV1A64_OP(ByteMarker.Undefined);
}
function FromValue(value) {
  return IsTypeArray(value) ? FromTypeArray(value) : IsDate(value) ? FromDate(value) : IsRegExp(value) ? FromRegExp(value) : IsBoolean2(value) ? FromBoolean(value.valueOf()) : IsString2(value) ? FromString(value.valueOf()) : IsNumber2(value) ? FromNumber(value.valueOf()) : IsIEEE754(value) ? FromNumber(value) : IsArray(value) ? FromArray(value) : IsBoolean(value) ? FromBoolean(value) : IsBigInt(value) ? FromBigInt(value) : IsConstructor(value) ? FromConstructor(value) : IsNull(value) ? FromNull(value) : IsObject(value) ? FromObject(value) : IsString(value) ? FromString(value) : IsSymbol(value) ? FromSymbol(value) : IsUndefined(value) ? FromUndefined(value) : IsFunction(value) ? FromFunction(value) : Unreachable();
}
function Hex(limb) {
  return limb.toString(16).padStart(4, "0");
}
function Hash(value) {
  A0 = 8997, A1 = 33826, A2 = 40164, A3 = 52210;
  FromValue(value);
  return `${Hex(A3)}${Hex(A2)}${Hex(A1)}${Hex(A0)}`;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/locale/en_US.mjs
function en_US(error) {
  switch (error.keyword) {
    case "additionalProperties":
      return "must not have additional properties";
    case "anyOf":
      return "must match a schema in anyOf";
    case "boolean":
      return "schema is false";
    case "const":
      return "must be equal to constant";
    case "contains":
      return "must contain at least 1 valid item";
    case "dependencies":
      return `must have properties ${error.params.dependencies.join(", ")} when property ${error.params.property} is present`;
    case "dependentRequired":
      return `must have properties ${error.params.dependencies.join(", ")} when property ${error.params.property} is present`;
    case "enum":
      return "must be equal to one of the allowed values";
    case "exclusiveMaximum":
      return `must be ${error.params.comparison} ${error.params.limit}`;
    case "exclusiveMinimum":
      return `must be ${error.params.comparison} ${error.params.limit}`;
    case "format":
      return `must match format "${error.params.format}"`;
    case "if":
      return `must match "${error.params.failingKeyword}" schema`;
    case "maxItems":
      return `must not have more than ${error.params.limit} items`;
    case "maxLength":
      return `must not have more than ${error.params.limit} characters`;
    case "maxProperties":
      return `must not have more than ${error.params.limit} properties`;
    case "maximum":
      return `must be ${error.params.comparison} ${error.params.limit}`;
    case "minItems":
      return `must not have fewer than ${error.params.limit} items`;
    case "minLength":
      return `must not have fewer than ${error.params.limit} characters`;
    case "minProperties":
      return `must not have fewer than ${error.params.limit} properties`;
    case "minimum":
      return `must be ${error.params.comparison} ${error.params.limit}`;
    case "multipleOf":
      return `must be multiple of ${error.params.multipleOf}`;
    case "not":
      return "must not be valid";
    case "oneOf":
      return "must match exactly one schema in oneOf";
    case "pattern":
      return `must match pattern "${error.params.pattern}"`;
    case "propertyNames":
      return `property names ${error.params.propertyNames.join(", ")} are invalid`;
    case "required":
      return `must have required properties ${error.params.requiredProperties.join(", ")}`;
    case "type":
      return typeof error.params.type === "string" ? `must be ${error.params.type}` : `must be either ${error.params.type.join(" or ")}`;
    case "unevaluatedItems":
      return "must not have unevaluated items";
    case "unevaluatedProperties":
      return "must not have unevaluated properties";
    case "uniqueItems":
      return `must not have duplicate items`;
    case "~refine":
      return error.params.message;
    default:
      return "an unknown validation error occurred";
  }
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/locale/_config.mjs
var locale = en_US;
function Get2() {
  return locale;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/_codec.mjs
function IsCodec(value) {
  return IsSchema(value) && HasPropertyKey(value, "~codec") && IsObject(value["~codec"]) && HasPropertyKey(value["~codec"], "encode") && HasPropertyKey(value["~codec"], "decode");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/_immutable.mjs
function IsImmutable(value) {
  return IsSchema(value) && HasPropertyKey(value, "~immutable");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/_add_readonly.mjs
function AddReadonly(type, options = {}) {
  return AddReadonlyAction(type, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/_readonly.mjs
function IsReadonly(value) {
  return IsSchema(value) && HasPropertyKey(value, "~readonly");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/bigint.mjs
var BigIntPattern = "-?(?:0|[1-9][0-9]*)n";
function BigInt2(options) {
  return Create({ "~kind": "BigInt" }, { type: "bigint" }, options);
}
function IsBigInt2(value) {
  return IsKind(value, "BigInt");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/boolean.mjs
function Boolean2(options) {
  return Create({ "~kind": "Boolean" }, { type: "boolean" }, options);
}
function IsBoolean3(value) {
  return IsKind(value, "Boolean");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/integer.mjs
var IntegerPattern = "-?(?:0|[1-9][0-9]*)";
function Integer(options) {
  return Create({ "~kind": "Integer" }, { type: "integer" }, options);
}
function IsInteger2(value) {
  return IsKind(value, "Integer");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/literal.mjs
class InvalidLiteralValue extends Error {
  constructor(value) {
    super(`Invalid Literal value`);
    Object.defineProperty(this, "cause", {
      value: { value },
      writable: false,
      configurable: false,
      enumerable: false
    });
  }
}
function LiteralTypeName(value) {
  return IsBigInt(value) ? "bigint" : IsBoolean(value) ? "boolean" : IsNumber(value) ? "number" : IsString(value) ? "string" : (() => {
    throw new InvalidLiteralValue(value);
  })();
}
function Literal(value, options) {
  return Create({ "~kind": "Literal" }, { type: LiteralTypeName(value), const: value }, options);
}
function IsLiteralValue(value) {
  return IsBigInt(value) || IsBoolean(value) || IsNumber(value) || IsString(value);
}
function IsLiteralBigInt(value) {
  return IsLiteral(value) && IsBigInt(value.const);
}
function IsLiteralBoolean(value) {
  return IsLiteral(value) && IsBoolean(value.const);
}
function IsLiteralNumber(value) {
  return IsLiteral(value) && IsNumber(value.const);
}
function IsLiteralString(value) {
  return IsLiteral(value) && IsString(value.const);
}
function IsLiteral(value) {
  return IsKind(value, "Literal");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/null.mjs
function Null(options) {
  return Create({ "~kind": "Null" }, { type: "null" }, options);
}
function IsNull2(value) {
  return IsKind(value, "Null");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/number.mjs
var NumberPattern = "-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?";
function Number2(options) {
  return Create({ "~kind": "Number" }, { type: "number" }, options);
}
function IsNumber3(value) {
  return IsKind(value, "Number");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/symbol.mjs
function Symbol2(options) {
  return Create({ "~kind": "Symbol" }, { type: "symbol" }, options);
}
function IsSymbol2(value) {
  return IsKind(value, "Symbol");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/string.mjs
var StringPattern = ".*";
function String2(options) {
  return Create({ "~kind": "String" }, { type: "string" }, options);
}
function IsString3(value) {
  return IsKind(value, "String");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/union.mjs
function Union(anyOf, options = {}) {
  return Create({ "~kind": "Union" }, { anyOf }, options);
}
function IsUnion(value) {
  return IsKind(value, "Union");
}
function UnionOptions(type) {
  return Discard(type, ["~kind", "anyOf"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/patterns/pattern.mjs
function ParsePatternIntoTypes(pattern) {
  const parsed = Pattern(pattern);
  const result = IsEqual(parsed.length, 2) ? parsed[0] : [];
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/template_literal/is_finite.mjs
function FromLiteral(_value) {
  return true;
}
function FromTypesReduce(types) {
  return ShiftLeft(types, (left, right) => FromType(left) ? FromTypesReduce(right) : false, () => true);
}
function FromTypes(types) {
  const result = IsEqual(types.length, 0) ? false : FromTypesReduce(types);
  return result;
}
function FromType(type) {
  return IsUnion(type) ? FromTypes(type.anyOf) : IsLiteral(type) ? FromLiteral(type.const) : false;
}
function IsTemplateLiteralFinite(types) {
  const result = FromTypes(types);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/template_literal/create.mjs
function TemplateLiteralCreate(pattern) {
  return Create({ ["~kind"]: "TemplateLiteral" }, { type: "string", pattern }, {});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/template_literal/decode.mjs
function FromLiteralPush(variants, value, result = []) {
  return ShiftLeft(variants, (left, right) => FromLiteralPush(right, value, [...result, `${left}${value}`]), () => result);
}
function FromLiteral2(variants, value) {
  return IsEqual(variants.length, 0) ? [`${value}`] : FromLiteralPush(variants, value);
}
function FromUnion(variants, types, result = []) {
  return ShiftLeft(types, (left, right) => FromUnion(variants, right, [...result, ...FromType2(variants, left)]), () => result);
}
function FromType2(variants, type) {
  const result = IsUnion(type) ? FromUnion(variants, type.anyOf) : IsLiteral(type) ? FromLiteral2(variants, type.const) : Unreachable();
  return result;
}
function DecodeFromSpan(variants, types) {
  return ShiftLeft(types, (left, right) => DecodeFromSpan(FromType2(variants, left), right), () => variants);
}
function VariantsToLiterals(variants) {
  return variants.map((variant) => Literal(variant));
}
function DecodeTypesAsUnion(types) {
  const variants = DecodeFromSpan([], types);
  const literals = VariantsToLiterals(variants);
  const result = Union(literals);
  return result;
}
function DecodeTypes(types) {
  return IsEqual(types.length, 0) ? Unreachable() : IsEqual(types.length, 1) && IsLiteral(types[0]) ? types[0] : DecodeTypesAsUnion(types);
}
function TemplateLiteralDecodeUnsafe(pattern) {
  const types = ParsePatternIntoTypes(pattern);
  const result = IsEqual(types.length, 0) ? String2() : IsTemplateLiteralFinite(types) ? DecodeTypes(types) : TemplateLiteralCreate(pattern);
  return result;
}
function TemplateLiteralDecode(pattern) {
  const decoded = TemplateLiteralDecodeUnsafe(pattern);
  const result = IsTemplateLiteral(decoded) ? String2() : decoded;
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/record_create.mjs
function CreateRecord(key, value) {
  const type = "object";
  const patternProperties = { [key]: value };
  return Create({ ["~kind"]: "Record" }, { type, patternProperties });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_any.mjs
function FromAnyKey(value) {
  return CreateRecord(StringKey, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_boolean.mjs
function FromBooleanKey(value) {
  return _Object_({ true: value, false: value });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/tuple.mjs
function Tuple(types, options = {}) {
  const [items, minItems, additionalItems] = [types, types.length, false];
  return Create({ ["~kind"]: "Tuple" }, { type: "array", additionalItems, items, minItems }, options);
}
function IsTuple(value) {
  return IsKind(value, "Tuple");
}
function TupleOptions(type) {
  return Discard(type, ["~kind", "type", "items", "minItems", "additionalItems"]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/tuple/to_object.mjs
function TupleElementsToProperties(types) {
  const result = types.reduceRight((result, right, index) => {
    return { [index]: right, ...result };
  }, {});
  return result;
}
function TupleToObject(type) {
  const properties = TupleElementsToProperties(type.items);
  const result = _Object_(properties);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/optional/instantiate_remove.mjs
function RemoveOptionalOperation(type) {
  return Discard(type, ["~optional"]);
}
function RemoveOptionalAction(type, options) {
  const result = Update(RemoveOptionalOperation(type), {}, options);
  return result;
}
function RemoveOptionalInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return RemoveOptionalAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly/instantiate_remove.mjs
function RemoveReadonlyOperation(type) {
  return Discard(type, ["~readonly"]);
}
function RemoveReadonlyAction(type, options) {
  const result = Update(RemoveReadonlyOperation(type), {}, options);
  return result;
}
function RemoveReadonlyInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return RemoveReadonlyAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/property.mjs
function EvaluatePropertyIntersect(left, right) {
  const isReadonly = IsReadonly(left) && IsReadonly(right);
  const isOptional = IsOptional(left) && IsOptional(right);
  const evaluated = EvaluateIntersect([left, right]);
  const property = RemoveReadonlyAction(RemoveOptionalAction(evaluated, {}), {});
  return isReadonly && isOptional ? AddReadonlyAction(AddOptionalAction(property, {}), {}) : isReadonly ? AddReadonlyAction(property, {}) : isOptional ? AddOptionalAction(property, {}) : property;
}
function EvaluatePropertyUnion(left, right) {
  const isReadonly = IsReadonly(left) || IsReadonly(right);
  const isOptional = IsOptional(left) || IsOptional(right);
  const leftProperty = RemoveReadonlyAction(RemoveOptionalAction(left, {}), {});
  const rightProperty = RemoveReadonlyAction(RemoveOptionalAction(right, {}), {});
  const property = EvaluateUnion([leftProperty, rightProperty]);
  return isReadonly && isOptional ? AddReadonlyAction(AddOptionalAction(property, {}), {}) : isReadonly ? AddReadonlyAction(property, {}) : isOptional ? AddOptionalAction(property, {}) : property;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/composite.mjs
function CompositePropertyKey(left, right, key) {
  return key in left ? key in right ? EvaluatePropertyIntersect(left[key], right[key]) : left[key] : (key in right) ? right[key] : Never();
}
function CompositeProperties(left, right) {
  const keys = new Set([...Keys(left), ...Keys(right)]);
  const result = [...keys].reduce((result, key) => {
    return { ...result, [key]: CompositePropertyKey(left, right, key) };
  }, {});
  return result;
}
function GetProperties(type) {
  const result = IsObject2(type) ? type.properties : IsTuple(type) ? TupleElementsToProperties(type.items) : {};
  return result;
}
function Composite(left, right) {
  const leftProperties = GetProperties(left);
  const rightProperties = GetProperties(right);
  const properties = CompositeProperties(leftProperties, rightProperties);
  const result = _Object_(properties);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/narrow.mjs
function NarrowCompareRule(left, right) {
  const result = Compare(left, right);
  return IsEqual(result, CompareResultLeftInside) ? left : IsEqual(result, CompareResultRightInside) ? right : IsEqual(result, CompareResultEqual) ? right : Never();
}
function CanComposite(type) {
  return IsObject2(type) || IsTuple(type);
}
function NarrowCompositeRule(left, right) {
  const canCompositeLeft = CanComposite(left);
  const canCompositeRight = CanComposite(right);
  return canCompositeLeft && canCompositeRight ? Composite(left, right) : canCompositeLeft && !canCompositeRight ? left : !canCompositeLeft && canCompositeRight ? right : NarrowCompareRule(left, right);
}
function Narrow(left, right) {
  return IsNever(left) ? left : IsAny(left) ? left : IsUnknown(left) ? right : IsNever(right) ? right : IsAny(right) ? right : IsUnknown(right) ? left : NarrowCompositeRule(left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/distribute.mjs
function ShouldEvaluate(left, right) {
  const result = IsUnion(left) || IsUnion(right);
  return result;
}
function DistributeOperation(left, right) {
  const evaluatedLeft = EvaluateType(left);
  const evaluatedRight = EvaluateType(right);
  const shouldEvaluate = ShouldEvaluate(evaluatedLeft, evaluatedRight);
  const result = shouldEvaluate ? EvaluateIntersect([evaluatedLeft, evaluatedRight]) : Narrow(evaluatedLeft, evaluatedRight);
  return result;
}
function DistributeType(type, types, result = []) {
  return ShiftLeft(types, (left, right) => DistributeType(type, right, [...result, DistributeOperation(left, type)]), () => IsEqual(result.length, 0) ? [type] : result);
}
function DistributeUnion(types, distribution, result = []) {
  return ShiftLeft(types, (left, right) => DistributeUnion(right, distribution, [...result, ...Distribute([left], distribution)]), () => result);
}
function Distribute(types, result = []) {
  return ShiftLeft(types, (left, right) => IsUnion(left) ? Distribute(right, DistributeUnion(left.anyOf, result)) : Distribute(right, DistributeType(left, result)), () => result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/exclude/operation.mjs
function ExcludeType(left, right) {
  const check = Extends({}, left, right);
  const result = IsExtendsTrueLike(check) ? [] : [left];
  return result;
}
function ExcludeUnion(left, right, result = []) {
  return ShiftLeft(left, (head, tail) => ExcludeUnion(tail, right, [...result, ...ExcludeType(head, right)]), () => result);
}
function ExcludeOperation(left, right) {
  const evaluated = EvaluateType(left);
  const canonical = IsUnion(evaluated) ? evaluated.anyOf : [evaluated];
  const remaining = ExcludeUnion(canonical, right);
  const result = EvaluateUnion(remaining);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/evaluate.mjs
function EvaluateDependent(if_, then_, else_) {
  const intersected = EvaluateIntersect([if_, then_]);
  const excluded = ExcludeOperation(else_, if_);
  const result = EvaluateUnion([intersected, excluded]);
  return result;
}
function EvaluateEnum(values, result = []) {
  return ShiftLeft(values, (left, right) => EvaluateEnum(right, [...result, Literal(left)]), () => EvaluateUnion(result));
}
function EvaluateIntersect(types) {
  const distribution = Distribute(types);
  const broadend = Broaden(distribution);
  const result = EvaluateUnion(broadend);
  return result;
}
function EvaluateTemplateLiteral(pattern) {
  const evaluated = TemplateLiteralDecode(pattern);
  const result = EvaluateType(evaluated);
  return result;
}
function EvaluateUnion(types) {
  const broadend = Broaden(types);
  const result = EvaluateUnionFast(broadend);
  return result;
}
function EvaluateType(type) {
  const result = IsDependent(type) ? EvaluateDependent(type.if, type.then, type.else) : IsEnum(type) ? EvaluateEnum(type.enum) : IsIntersect(type) ? EvaluateIntersect(type.allOf) : IsTemplateLiteral(type) ? EvaluateTemplateLiteral(type.pattern) : IsUnion(type) ? EvaluateUnion(type.anyOf) : type;
  return result;
}
function EvaluateUnionFast(types) {
  const result = IsEqual(types.length, 1) ? types[0] : IsEqual(types.length, 0) ? Never() : Union(types);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_enum.mjs
function FromEnumKey(values, value) {
  const unionKey = EvaluateEnum(values);
  const result = FromKey(unionKey, value);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_integer.mjs
function FromIntegerKey(_key, value) {
  const result = CreateRecord(IntegerKey, value);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_intersect.mjs
function FromIntersectKey(types, value) {
  const evaluatedKey = EvaluateIntersect(types);
  const result = FromKey(evaluatedKey, value);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_literal.mjs
function FromLiteralKey(key, value) {
  return IsString(key) || IsNumber(key) ? _Object_({ [key]: value }) : IsEqual(key, false) ? _Object_({ false: value }) : IsEqual(key, true) ? _Object_({ true: value }) : _Object_({});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_number.mjs
function FromNumberKey(_key, value) {
  const result = CreateRecord(NumberKey, value);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_string.mjs
function FromStringKey(key, value) {
  return HasPropertyKey(key, "pattern") && (IsString(key.pattern) || key.pattern instanceof RegExp) ? CreateRecord(key.pattern.toString(), value) : CreateRecord(StringKey, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_template_literal.mjs
function FromTemplateKey(pattern, value) {
  const types = ParsePatternIntoTypes(pattern);
  const finite = IsTemplateLiteralFinite(types);
  const result = finite ? FromKey(EvaluateTemplateLiteral(pattern), value) : CreateRecord(pattern, value);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/flatten.mjs
function FlattenType(type) {
  const result = IsUnion(type) ? Flatten(type.anyOf) : [type];
  return result;
}
function Flatten(types, result = []) {
  return ShiftLeft(types, (left, right) => Flatten(right, [...result, ...FlattenType(left)]), () => result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key_union.mjs
function StringOrNumberCheck(types) {
  return types.some((type) => IsString3(type) || IsNumber3(type) || IsInteger2(type));
}
function TryBuildRecord(types, value) {
  return IsEqual(StringOrNumberCheck(types), true) ? CreateRecord(StringKey, value) : undefined;
}
function CreateProperties(types, value) {
  return types.reduce((result, left) => {
    return IsLiteral(left) && (IsString(left.const) || IsNumber(left.const)) ? { ...result, [left.const]: value } : result;
  }, {});
}
function CreateObject(types, value) {
  const properties = CreateProperties(types, value);
  const result = _Object_(properties);
  return result;
}
function FromUnionKey(types, value) {
  const flattened = Flatten(types);
  const record = TryBuildRecord(flattened, value);
  return IsSchema(record) ? record : CreateObject(flattened, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/from_key.mjs
function FromKey(key, value) {
  const result = IsAny(key) ? FromAnyKey(value) : IsBoolean3(key) ? FromBooleanKey(value) : IsEnum(key) ? FromEnumKey(key.enum, value) : IsInteger2(key) ? FromIntegerKey(key, value) : IsIntersect(key) ? FromIntersectKey(key.allOf, value) : IsLiteral(key) ? FromLiteralKey(key.const, value) : IsNumber3(key) ? FromNumberKey(key, value) : IsUnion(key) ? FromUnionKey(key.anyOf, value) : IsString3(key) ? FromStringKey(key, value) : IsTemplateLiteral(key) ? FromTemplateKey(key.pattern, value) : _Object_({});
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/record/instantiate.mjs
function RecordAction(key, value, options) {
  const result = CanInstantiate([key]) ? Update(FromKey(key, value), {}, options) : RecordDeferred(key, value, options);
  return result;
}
function RecordInstantiate(context, state, key, value, options) {
  const instantiatedKey = InstantiateType(context, state, key);
  const instantiatedValue = InstantiateType(context, state, value);
  return RecordAction(instantiatedKey, instantiatedValue, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/record.mjs
var IntegerKey = `^${IntegerPattern}$`;
var NumberKey = `^${NumberPattern}$`;
var StringKey = `^${StringPattern}$`;
function RecordDeferred(key, value, options = {}) {
  return Deferred("Record", [key, value], options);
}
function Record(key, value, options = {}) {
  return RecordAction(key, value, options);
}
function RecordFromPattern(pattern, value) {
  return CreateRecord(pattern, value);
}
function RecordPatternToType(pattern) {
  const result = IsEqual(pattern, StringKey) ? String2() : IsEqual(pattern, IntegerKey) ? Integer() : IsEqual(pattern, NumberKey) ? Number2() : TemplateLiteralDecodeUnsafe(pattern);
  return result;
}
function RecordPattern(type) {
  return Keys(type.patternProperties)[0];
}
function RecordKey(type) {
  const pattern = RecordPattern(type);
  const result = RecordPatternToType(pattern);
  return result;
}
function RecordValue(type) {
  return type.patternProperties[RecordPattern(type)];
}
function IsRecord(value) {
  return IsKind(value, "Record");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/rest.mjs
function Rest(type) {
  return Create({ "~kind": "Rest" }, { type: "rest", items: type }, {});
}
function IsRest(value) {
  return IsKind(value, "Rest");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/this.mjs
function IsThis(value) {
  return IsKind(value, "This");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/undefined.mjs
function Undefined(options) {
  return Create({ "~kind": "Undefined" }, { type: "undefined" }, options);
}
function IsUndefined2(value) {
  return IsKind(value, "Undefined");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/void.mjs
function IsVoid(value) {
  return IsKind(value, "Void");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/mapping.mjs
function PatternBigIntMapping(input) {
  return BigInt2();
}
function PatternStringMapping(input) {
  return String2();
}
function PatternNumberMapping(input) {
  return Number2();
}
function PatternIntegerMapping(input) {
  return Integer();
}
function PatternNeverMapping(input) {
  return Never();
}
function PatternTextMapping(input) {
  return Literal(input);
}
function PatternBaseMapping(input) {
  return input;
}
function PatternGroupMapping(input) {
  return Union(input[1]);
}
function PatternUnionMapping(input) {
  return input.length === 3 ? [...input[0], ...input[2]] : input.length === 1 ? [...input[0]] : [];
}
function PatternTermMapping(input) {
  return [input[0], ...input[1]];
}
function PatternBodyMapping(input) {
  return input;
}
function PatternMapping(input) {
  return input[1];
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/internal/match.mjs
function IsMatch(value) {
  return IsEqual(value.length, 2);
}
function Match2(input, ok, fail) {
  return IsMatch(input) ? ok(input[0], input[1]) : fail();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/internal/take.mjs
function TakeVariant(variant, input) {
  return IsEqual(input.indexOf(variant), 0) ? [variant, input.slice(variant.length)] : [];
}
function Take(variants, input) {
  for (let i = 0;i < variants.length; i++) {
    const result = TakeVariant(variants[i], input);
    if (IsMatch(result))
      return result;
  }
  return [];
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/internal/char.mjs
function Range(start, end) {
  return Array.from({ length: end - start + 1 }, (_, i) => String.fromCharCode(start + i));
}
var Alpha = [
  ...Range(97, 122),
  ...Range(65, 90)
];
var Zero = "0";
var NonZero = Range(49, 57);
var Digit = [Zero, ...NonZero];
var WhiteSpace = " ";
var NewLine = `
`;
var UnderScore = "_";
var DollarSign = "$";

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/internal/trim.mjs
var LineComment = "//";
var OpenComment = "/*";
var CloseComment = "*/";
function DiscardMultilineComment(input) {
  const index = input.indexOf(CloseComment);
  const result = IsEqual(index, -1) ? "" : input.slice(index + 2);
  return result;
}
function DiscardLineComment(input) {
  const index = input.indexOf(NewLine);
  const result = IsEqual(index, -1) ? "" : input.slice(index);
  return result;
}
function TrimStartUntilNewline(input) {
  return input.replace(/^[ \t\r\f\v]+/, "");
}
function TrimWhitespace(input) {
  const trimmed = TrimStartUntilNewline(input);
  return trimmed.startsWith(OpenComment) ? TrimWhitespace(DiscardMultilineComment(trimmed.slice(2))) : trimmed.startsWith(LineComment) ? TrimWhitespace(DiscardLineComment(trimmed.slice(2))) : trimmed;
}
function Trim(input) {
  const trimmed = input.trimStart();
  return trimmed.startsWith(OpenComment) ? Trim(DiscardMultilineComment(trimmed.slice(2))) : trimmed.startsWith(LineComment) ? Trim(DiscardLineComment(trimmed.slice(2))) : trimmed;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/unsigned_integer.mjs
var AllowedDigits = [...Digit, UnderScore];
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/const.mjs
function TakeConst(const_, input) {
  return Take([const_], input);
}
function Const(const_, input) {
  return IsEqual(const_, "") ? ["", input] : const_.startsWith(NewLine) ? TakeConst(const_, TrimWhitespace(input)) : const_.startsWith(WhiteSpace) ? TakeConst(const_, input) : TakeConst(const_, Trim(input));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/ident.mjs
var Initial = [...Alpha, UnderScore, DollarSign];
var Remaining = [...Initial, ...Digit];
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/unsigned_number.mjs
var AllowedDigits2 = [...Digit, UnderScore];
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/until.mjs
function TakeOne(input) {
  const result = IsEqual(input, "") ? [] : [input.slice(0, 1), input.slice(1)];
  return result;
}
function IsInputMatchSentinal(end, input) {
  return ShiftLeft(end, (left, right) => input.startsWith(left) ? true : IsInputMatchSentinal(right, input), () => false);
}
function Until(end, input, result = "") {
  return Match2(TakeOne(input), (One, Rest) => IsInputMatchSentinal(end, input) ? [result, input] : Until(end, Rest, `${result}${One}`), () => []);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/token/until_1.mjs
function Until_1(end, input) {
  return Match2(Until(end, input), (Until, UntilRest) => IsEqual(Until, "") ? [] : [Until, UntilRest], () => []);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/script/parser.mjs
var If = (result, left, right = () => []) => result.length === 2 ? left(result) : right();
var PatternBigInt = (input) => If(Const("-?(?:0|[1-9][0-9]*)n", input), ([_0, input]) => [PatternBigIntMapping(_0), input]);
var PatternString = (input) => If(Const(".*", input), ([_0, input]) => [PatternStringMapping(_0), input]);
var PatternNumber = (input) => If(Const("-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?", input), ([_0, input]) => [PatternNumberMapping(_0), input]);
var PatternInteger = (input) => If(Const("-?(?:0|[1-9][0-9]*)", input), ([_0, input]) => [PatternIntegerMapping(_0), input]);
var PatternNever = (input) => If(Const("(?!)", input), ([_0, input]) => [PatternNeverMapping(_0), input]);
var PatternText = (input) => If(Until_1(["-?(?:0|[1-9][0-9]*)n", ".*", "-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?", "-?(?:0|[1-9][0-9]*)", "(?!)", "(", ")", "$", "|"], input), ([_0, input]) => [PatternTextMapping(_0), input]);
var PatternBase = (input) => If(If(PatternBigInt(input), ([_0, input]) => [_0, input], () => If(PatternString(input), ([_0, input]) => [_0, input], () => If(PatternNumber(input), ([_0, input]) => [_0, input], () => If(PatternInteger(input), ([_0, input]) => [_0, input], () => If(PatternNever(input), ([_0, input]) => [_0, input], () => If(PatternGroup(input), ([_0, input]) => [_0, input], () => If(PatternText(input), ([_0, input]) => [_0, input], () => []))))))), ([_0, input]) => [PatternBaseMapping(_0), input]);
var PatternGroup = (input) => If(If(Const("(", input), ([_0, input]) => If(PatternBody(input), ([_1, input]) => If(Const(")", input), ([_2, input]) => [[_0, _1, _2], input]))), ([_0, input]) => [PatternGroupMapping(_0), input]);
var PatternUnion = (input) => If(If(If(PatternTerm(input), ([_0, input]) => If(Const("|", input), ([_1, input]) => If(PatternUnion(input), ([_2, input]) => [[_0, _1, _2], input]))), ([_0, input]) => [_0, input], () => If(If(PatternTerm(input), ([_0, input]) => [[_0], input]), ([_0, input]) => [_0, input], () => If([[], input], ([_0, input]) => [_0, input], () => []))), ([_0, input]) => [PatternUnionMapping(_0), input]);
var PatternTerm = (input) => If(If(PatternBase(input), ([_0, input]) => If(PatternBody(input), ([_1, input]) => [[_0, _1], input])), ([_0, input]) => [PatternTermMapping(_0), input]);
var PatternBody = (input) => If(If(PatternUnion(input), ([_0, input]) => [_0, input], () => If(PatternTerm(input), ([_0, input]) => [_0, input], () => [])), ([_0, input]) => [PatternBodyMapping(_0), input]);
var Pattern = (input) => If(If(Const("^", input), ([_0, input]) => If(PatternBody(input), ([_1, input]) => If(Const("$", input), ([_2, input]) => [[_0, _1, _2], input]))), ([_0, input]) => [PatternMapping(_0), input]);

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/template_literal/encode.mjs
function JoinString(input) {
  return input.join("|");
}
function UnwrapTemplateLiteralPattern(pattern) {
  return pattern.slice(1, pattern.length - 1);
}
function EncodeLiteral(value, right, pattern) {
  return EncodeTypes(right, `${pattern}${value}`);
}
function EncodeBigInt(right, pattern) {
  return EncodeTypes(right, `${pattern}${BigIntPattern}`);
}
function EncodeInteger(right, pattern) {
  return EncodeTypes(right, `${pattern}${IntegerPattern}`);
}
function EncodeNumber(right, pattern) {
  return EncodeTypes(right, `${pattern}${NumberPattern}`);
}
function EncodeBoolean(right, pattern) {
  return EncodeType(Union([Literal("false"), Literal("true")]), right, pattern);
}
function EncodeString(right, pattern) {
  return EncodeTypes(right, `${pattern}${StringPattern}`);
}
function EncodeTemplateLiteral(templatePattern, right, pattern) {
  return EncodeTypes(right, `${pattern}${UnwrapTemplateLiteralPattern(templatePattern)}`);
}
function EncodeTemplateLiteralDeferred(types, right, pattern) {
  const templateLiteral = TemplateLiteralAction(types, {});
  const result = EncodeType(templateLiteral, right, pattern);
  return result;
}
function EncodeEnum(values, right, pattern) {
  const evaluated = EvaluateEnum(values);
  return EncodeType(evaluated, right, pattern);
}
function EncodeUnion(types, right, pattern, result = []) {
  return ShiftLeft(types, (head, tail) => EncodeUnion(tail, right, pattern, [...result, EncodeType(head, [], "")]), () => EncodeTypes(right, `${pattern}(${JoinString(result)})`));
}
function EncodeType(type, right, pattern) {
  return IsEnum(type) ? EncodeEnum(type.enum, right, pattern) : IsInteger2(type) ? EncodeInteger(right, pattern) : IsLiteral(type) ? EncodeLiteral(type.const, right, pattern) : IsBigInt2(type) ? EncodeBigInt(right, pattern) : IsBoolean3(type) ? EncodeBoolean(right, pattern) : IsNumber3(type) ? EncodeNumber(right, pattern) : IsString3(type) ? EncodeString(right, pattern) : IsTemplateLiteral(type) ? EncodeTemplateLiteral(type.pattern, right, pattern) : IsTemplateLiteralDeferred(type) ? EncodeTemplateLiteralDeferred(type.parameters[0], right, pattern) : IsUnion(type) ? EncodeUnion(type.anyOf, right, pattern) : NeverPattern;
}
function EncodeTypes(types, pattern) {
  return ShiftLeft(types, (left, right) => EncodeType(left, right, pattern), () => pattern);
}
function EncodePattern(types) {
  const encoded = EncodeTypes(types, "");
  const result = `^${encoded}$`;
  return result;
}
function TemplateLiteralEncode(types) {
  const pattern = EncodePattern(types);
  const result = TemplateLiteralCreate(pattern);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/template_literal/instantiate.mjs
function TemplateLiteralAction(types, options) {
  const result = CanInstantiate(types) ? Update(TemplateLiteralEncode(types), {}, options) : TemplateLiteralDeferred(types, options);
  return result;
}
function TemplateLiteralInstantiate(context, state, types, options) {
  const instantiatedTypes = InstantiateTypes(context, state, types);
  return TemplateLiteralAction(instantiatedTypes, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/template_literal.mjs
function TemplateLiteralDeferred(types, options = {}) {
  return Deferred("TemplateLiteral", [types], options);
}
function IsTemplateLiteralDeferred(value) {
  return IsSchema(value) && HasPropertyKey(value, "action") && IsEqual(value.action, "TemplateLiteral");
}
function IsTemplateLiteral(value) {
  return IsKind(value, "TemplateLiteral");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/result.mjs
function ExtendsUnion(inferred) {
  return Create({ ["~kind"]: "ExtendsUnion" }, { inferred });
}
function IsExtendsUnion(value) {
  return IsObject(value) && HasPropertyKey(value, "~kind") && HasPropertyKey(value, "inferred") && IsEqual(value["~kind"], "ExtendsUnion") && IsObject(value.inferred);
}
function ExtendsTrue(inferred) {
  return Create({ ["~kind"]: "ExtendsTrue" }, { inferred });
}
function IsExtendsTrue(value) {
  return IsObject(value) && HasPropertyKey(value, "~kind") && HasPropertyKey(value, "inferred") && IsEqual(value["~kind"], "ExtendsTrue") && IsObject(value.inferred);
}
function ExtendsFalse() {
  return Create({ ["~kind"]: "ExtendsFalse" }, {});
}
function IsExtendsFalse(value) {
  return IsObject(value) && HasPropertyKey(value, "~kind") && IsEqual(value["~kind"], "ExtendsFalse");
}
function IsExtendsTrueLike(value) {
  return IsExtendsUnion(value) || IsExtendsTrue(value);
}
function Match3(result, true_, false_) {
  return IsExtendsTrueLike(result) ? true_(result.inferred) : false_();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/extends_right.mjs
function ExtendsRightInfer(inferred, name, left, right) {
  return Match3(ExtendsLeft(inferred, left, right), (checkInferred) => ExtendsTrue(Assign(Assign(inferred, checkInferred), { [name]: left })), () => ExtendsFalse());
}
function ExtendsRightAny(inferred, _left) {
  return ExtendsTrue(inferred);
}
function ExtendsRightDependent(inferred, left, if_, then_, else_) {
  return Match3(ExtendsLeft(inferred, left, if_), (inferred) => Match3(ExtendsLeft(inferred, left, then_), (inferred) => ExtendsTrue(inferred), () => ExtendsFalse()), () => Match3(ExtendsLeft(inferred, left, else_), (inferred) => ExtendsTrue(inferred), () => ExtendsFalse()));
}
function ExtendsRightEnum(inferred, left, right) {
  const evaluated = EvaluateEnum(right);
  return ExtendsLeft(inferred, left, evaluated);
}
function ExtendsRightIntersect(inferred, left, right) {
  return ShiftLeft(right, (head, tail) => Match3(ExtendsLeft(inferred, left, head), (inferred) => ExtendsRightIntersect(inferred, left, tail), () => ExtendsFalse()), () => ExtendsTrue(inferred));
}
function ExtendsRightTemplateLiteral(inferred, left, right) {
  const evaluated = EvaluateTemplateLiteral(right);
  return ExtendsLeft(inferred, left, evaluated);
}
function ExtendsRightUnion(inferred, left, right) {
  return ShiftLeft(right, (head, tail) => Match3(ExtendsLeft(inferred, left, head), (inferred) => ExtendsTrue(inferred), () => ExtendsRightUnion(inferred, left, tail)), () => ExtendsFalse());
}
function ExtendsRight(inferred, left, right) {
  return IsAny(right) ? ExtendsRightAny(inferred, left) : IsDependent(right) ? ExtendsRightDependent(inferred, left, right.if, right.then, right.else) : IsEnum(right) ? ExtendsRightEnum(inferred, left, right.enum) : IsInfer(right) ? ExtendsRightInfer(inferred, right.name, left, right.extends) : IsIntersect(right) ? ExtendsRightIntersect(inferred, left, right.allOf) : IsTemplateLiteral(right) ? ExtendsRightTemplateLiteral(inferred, left, right.pattern) : IsUnion(right) ? ExtendsRightUnion(inferred, left, right.anyOf) : IsUnknown(right) ? ExtendsTrue(inferred) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/any.mjs
function ExtendsAny(inferred, left, right) {
  return IsInfer(right) ? ExtendsRight(inferred, left, right) : IsAny(right) ? ExtendsTrue(inferred) : IsUnknown(right) ? ExtendsTrue(inferred) : ExtendsUnion(inferred);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/array.mjs
function ExtendsImmutable(left, right) {
  const isImmutableLeft = IsImmutable(left);
  const isImmutableRight = IsImmutable(right);
  return isImmutableLeft && isImmutableRight ? true : !isImmutableLeft && isImmutableRight ? true : isImmutableLeft && !isImmutableRight ? false : true;
}
function ExtendsArray(inferred, arrayLeft, left, right) {
  return IsArray2(right) ? ExtendsImmutable(arrayLeft, right) ? ExtendsLeft(inferred, left, right.items) : ExtendsFalse() : ExtendsRight(inferred, arrayLeft, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/bigint.mjs
function ExtendsBigInt(inferred, left, right) {
  return IsBigInt2(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/boolean.mjs
function ExtendsBoolean(inferred, left, right) {
  return IsBoolean3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/parameters.mjs
function ParameterCompare(inferred, left, leftRest, right, rightRest) {
  const checkLeft = IsInfer(right) ? left : right;
  const checkRight = IsInfer(right) ? right : left;
  const isLeftOptional = IsOptional(left);
  const isRightOptional = IsOptional(right);
  return !isLeftOptional && isRightOptional ? ExtendsFalse() : Match3(ExtendsLeft(inferred, checkLeft, checkRight), (inferred) => ExtendsParameters(inferred, leftRest, rightRest), () => ExtendsFalse());
}
function ParameterRight(inferred, left, leftRest, rightRest) {
  return ShiftLeft(rightRest, (head, tail) => ParameterCompare(inferred, left, leftRest, head, tail), () => IsOptional(left) ? ExtendsTrue(inferred) : ExtendsFalse());
}
function ParametersLeft(inferred, left, rightRest) {
  return ShiftLeft(left, (head, tail) => ParameterRight(inferred, head, tail, rightRest), () => ExtendsTrue(inferred));
}
function ExtendsParameters(inferred, left, right) {
  return ParametersLeft(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/return_type.mjs
function ExtendsReturnType(inferred, left, right) {
  return IsVoid(right) ? ExtendsTrue(inferred) : ExtendsLeft(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/constructor.mjs
function ExtendsConstructor(inferred, parameters, returnType, right) {
  return IsAny(right) ? ExtendsTrue(inferred) : IsUnknown(right) ? ExtendsTrue(inferred) : IsConstructor2(right) ? Match3(ExtendsParameters(inferred, parameters, right["parameters"]), (inferred) => ExtendsReturnType(inferred, returnType, right["instanceType"]), () => ExtendsFalse()) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/dependent.mjs
function ExtendsDependent(inferred, if_, then_, else_, right) {
  return Match3(ExtendsLeft(inferred, if_, right), () => ExtendsLeft(inferred, then_, right), () => ExtendsLeft(inferred, else_, right));
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/enum.mjs
function ExtendsEnum(inferred, left, right) {
  const evaluated = EvaluateEnum(left);
  return ExtendsLeft(inferred, evaluated, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/function.mjs
function ExtendsFunction(inferred, parameters, returnType, right) {
  return IsAny(right) ? ExtendsTrue(inferred) : IsUnknown(right) ? ExtendsTrue(inferred) : IsFunction2(right) ? Match3(ExtendsParameters(inferred, parameters, right["parameters"]), (inferred) => ExtendsReturnType(inferred, returnType, right["returnType"]), () => ExtendsFalse()) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/integer.mjs
function ExtendsInteger(inferred, left, right) {
  return IsInteger2(right) ? ExtendsTrue(inferred) : IsNumber3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/intersect.mjs
function ExtendsIntersect(inferred, left, right) {
  const evaluated = EvaluateIntersect(left);
  return ExtendsLeft(inferred, evaluated, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/literal.mjs
function ExtendsLiteralValue(inferred, left, right) {
  return left === right ? ExtendsTrue(inferred) : ExtendsFalse();
}
function ExtendsLiteralBigInt(inferred, left, right) {
  return IsLiteral(right) ? ExtendsLiteralValue(inferred, left, right.const) : IsBigInt2(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, Literal(left), right);
}
function ExtendsLiteralBoolean(inferred, left, right) {
  return IsLiteral(right) ? ExtendsLiteralValue(inferred, left, right.const) : IsBoolean3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, Literal(left), right);
}
function ExtendsLiteralNumber(inferred, left, right) {
  return IsLiteral(right) ? ExtendsLiteralValue(inferred, left, right.const) : IsNumber3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, Literal(left), right);
}
function ExtendsLiteralString(inferred, left, right) {
  return IsLiteral(right) ? ExtendsLiteralValue(inferred, left, right.const) : IsString3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, Literal(left), right);
}
function ExtendsLiteral(inferred, left, right) {
  return IsBigInt(left.const) ? ExtendsLiteralBigInt(inferred, left.const, right) : IsBoolean(left.const) ? ExtendsLiteralBoolean(inferred, left.const, right) : IsNumber(left.const) ? ExtendsLiteralNumber(inferred, left.const, right) : IsString(left.const) ? ExtendsLiteralString(inferred, left.const, right) : Unreachable();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/never.mjs
function ExtendsNever(inferred, left, right) {
  return IsInfer(right) ? ExtendsRight(inferred, left, right) : ExtendsTrue(inferred);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/null.mjs
function ExtendsNull(inferred, left, right) {
  return IsNull2(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/number.mjs
function ExtendsNumber(inferred, left, right) {
  return IsNumber3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/object.mjs
function ExtendsPropertyOptional(inferred, left, right) {
  return IsOptional(left) ? IsOptional(right) ? ExtendsTrue(inferred) : ExtendsFalse() : ExtendsTrue(inferred);
}
function ExtendsProperty(inferred, left, right) {
  return IsInfer(right) && IsNever(right.extends) ? ExtendsFalse() : Match3(ExtendsLeft(inferred, left, right), (inferred) => ExtendsPropertyOptional(inferred, left, right), () => ExtendsFalse());
}
function ExtractInferredProperties(keys, properties) {
  return keys.reduce((result, key) => {
    return key in properties ? IsExtendsTrueLike(properties[key]) ? { ...result, ...properties[key].inferred } : Unreachable() : Unreachable();
  }, {});
}
function ExtendsPropertiesComparer(inferred, left, right) {
  const properties = {};
  for (const rightKey of Keys(right)) {
    properties[rightKey] = rightKey in left ? ExtendsProperty({}, left[rightKey], right[rightKey]) : IsOptional(right[rightKey]) ? IsInfer(right[rightKey]) ? ExtendsTrue(Assign(inferred, { [right[rightKey].name]: right[rightKey].extends })) : ExtendsTrue(inferred) : ExtendsFalse();
  }
  const checked = Values(properties).every((result) => IsExtendsTrueLike(result));
  const extracted = checked ? ExtractInferredProperties(Keys(properties), properties) : {};
  return checked ? ExtendsTrue(extracted) : ExtendsFalse();
}
function ExtendsProperties(inferred, left, right) {
  const compared = ExtendsPropertiesComparer(inferred, left, right);
  return IsExtendsTrueLike(compared) ? ExtendsTrue(Assign(inferred, compared.inferred)) : ExtendsFalse();
}
function ExtendsObjectToObject(inferred, left, right) {
  return ExtendsProperties(inferred, left, right);
}
function RecordMergeInferred(left, right) {
  return Keys(right).reduce((result, key) => {
    return {
      ...result,
      [key]: HasPropertyKey(left, key) ? IsUnion(result[key]) ? Union([...result[key].anyOf, right[key]]) : Union([left[key], right[key]]) : right[key]
    };
  }, left);
}
function ExtendsRecordComparer(properties, keys, type, result) {
  return ShiftLeft(keys, (left, right) => Match3(ExtendsLeft({}, properties[left], type), (inferred) => ExtendsRecordComparer(properties, right, type, RecordMergeInferred(result, inferred)), () => ExtendsFalse()), () => ExtendsTrue(result));
}
function ExtendsObjectToRecord(inferred, properties, _pattern, value) {
  const keys = Keys(properties);
  const result = ExtendsRecordComparer(properties, keys, value, inferred);
  return result;
}
function ExtendsObject(inferred, left, right) {
  return IsRecord(right) ? ExtendsObjectToRecord(inferred, left, RecordPattern(right), RecordValue(right)) : IsObject2(right) ? ExtendsObjectToObject(inferred, left, right.properties) : ExtendsRight(inferred, _Object_(left), right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/record.mjs
function FromObject2(inferred, properties) {
  return IsEqual(Keys(properties).length, 0) ? ExtendsTrue(inferred) : ExtendsFalse();
}
function FromRecord(inferred, _leftKey, leftValue, _rightKey, rightValue) {
  return ExtendsLeft(inferred, leftValue, rightValue);
}
function ExtendsRecord(inferred, leftPattern, leftValue, right) {
  return IsRecord(right) ? FromRecord(inferred, RecordPatternToType(leftPattern), leftValue, RecordPatternToType(RecordPattern(right)), RecordValue(right)) : IsObject2(right) ? FromObject2(inferred, right.properties) : IsAny(right) ? ExtendsTrue(inferred) : IsUnknown(right) ? ExtendsTrue(inferred) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/string.mjs
function ExtendsString(inferred, left, right) {
  return IsString3(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/symbol.mjs
function ExtendsSymbol(inferred, left, right) {
  return IsSymbol2(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/template_literal.mjs
function ExtendsTemplateLiteral(inferred, left, right) {
  const evaluated = EvaluateTemplateLiteral(left);
  return ExtendsLeft(inferred, evaluated, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/inference.mjs
function Inferrable(name, type) {
  return Create({ "~kind": "Inferrable" }, { name, type }, {});
}
function IsInferable(value) {
  return IsObject(value) && HasPropertyKey(value, "~kind") && HasPropertyKey(value, "name") && HasPropertyKey(value, "type") && IsEqual(value["~kind"], "Inferrable") && IsString(value.name) && IsObject(value.type);
}
function TryRestInferable(type) {
  return IsRest(type) ? IsInfer(type.items) ? IsArray2(type.items.extends) ? Inferrable(type.items.name, type.items.extends.items) : IsUnknown(type.items.extends) ? Inferrable(type.items.name, type.items.extends) : undefined : Unreachable() : undefined;
}
function TryInferable(type) {
  return IsInfer(type) ? Inferrable(type.name, type.extends) : undefined;
}
function TryInferResults(rest, right) {
  const result = [];
  for (const head of rest) {
    if (!IsExtendsTrueLike(ExtendsLeft({}, head, right)))
      return;
    result.push(head);
  }
  return result;
}
function InferTupleResult(inferred, name, left, right) {
  const results = TryInferResults(left, right);
  return IsArray(results) ? ExtendsTrue(Assign(inferred, { [name]: Tuple(results) })) : ExtendsFalse();
}
function InferUnionResult(inferred, name, left, right) {
  const results = TryInferResults(left, right);
  return IsArray(results) ? ExtendsTrue(Assign(inferred, { [name]: Union(results) })) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/tuple.mjs
function Reverse(types) {
  return [...types].reverse();
}
function ApplyReverse(types, reversed) {
  return reversed ? Reverse(types) : types;
}
function Reversed(types) {
  const first = types.length > 0 ? types[0] : undefined;
  const inferrable = IsSchema(first) ? TryRestInferable(first) : undefined;
  return IsSchema(inferrable);
}
function ElementsCompare(inferred, reversed, left, leftRest, right, rightRest) {
  return Match3(ExtendsLeft(inferred, left, right), (checkInferred) => Elements(checkInferred, reversed, leftRest, rightRest), () => ExtendsFalse());
}
function ElementsLeft(inferred, reversed, leftRest, right, rightRest) {
  const inferable = TryRestInferable(right);
  return IsInferable(inferable) ? InferTupleResult(inferred, inferable["name"], ApplyReverse(leftRest, reversed), inferable["type"]) : ShiftLeft(leftRest, (head, tail) => ElementsCompare(inferred, reversed, head, tail, right, rightRest), () => ExtendsFalse());
}
function ElementsRight(inferred, reversed, leftRest, rightRest) {
  return ShiftLeft(rightRest, (head, tail) => ElementsLeft(inferred, reversed, leftRest, head, tail), () => IsEqual(leftRest.length, 0) ? ExtendsTrue(inferred) : ExtendsFalse());
}
function Elements(inferred, reversed, leftRest, rightRest) {
  return ElementsRight(inferred, reversed, leftRest, rightRest);
}
function ExtendsTupleToTuple(inferred, left, right) {
  const instantiatedRight = InstantiateElements(inferred, State([], []), right);
  const reversed = Reversed(instantiatedRight);
  return Elements(inferred, reversed, ApplyReverse(left, reversed), ApplyReverse(instantiatedRight, reversed));
}
function ExtendsTupleToArrayReduce(inferred, left, right) {
  for (const head of left) {
    const result = ExtendsLeft(inferred, head, right);
    if (!IsExtendsTrueLike(result))
      return result;
    inferred = result.inferred;
  }
  return ExtendsTrue(inferred);
}
function ExtendsTupleToArray(inferred, left, right) {
  const inferrable = TryInferable(right);
  return IsInferable(inferrable) ? InferUnionResult(inferred, inferrable["name"], left, inferrable["type"]) : ExtendsTupleToArrayReduce(inferred, left, right);
}
function ExtendsTuple(inferred, left, right) {
  const instantiatedLeft = InstantiateElements(inferred, State([], []), left);
  return IsTuple(right) ? ExtendsTupleToTuple(inferred, instantiatedLeft, right.items) : IsArray2(right) ? ExtendsTupleToArray(inferred, instantiatedLeft, right.items) : ExtendsRight(inferred, Tuple(instantiatedLeft), right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/undefined.mjs
function ExtendsUndefined(inferred, left, right) {
  return IsVoid(right) ? ExtendsTrue(inferred) : IsUndefined2(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/union.mjs
function ExtendsUnionSome(inferred, type, unionTypes) {
  return ShiftLeft(unionTypes, (head, tail) => Match3(ExtendsLeft(inferred, type, head), (inferred) => ExtendsTrue(inferred), () => ExtendsUnionSome(inferred, type, tail)), () => ExtendsFalse());
}
function ExtendsUnionLeft(inferred, left, right) {
  return ShiftLeft(left, (head, tail) => Match3(ExtendsUnionSome(inferred, head, right), (inferred) => ExtendsUnionLeft(inferred, tail, right), () => ExtendsFalse()), () => ExtendsTrue(inferred));
}
function ExtendsUnion2(inferred, left, right) {
  const inferrable = TryInferable(right);
  return IsInferable(inferrable) ? InferUnionResult(inferred, inferrable.name, left, inferrable.type) : IsUnion(right) ? ExtendsUnionLeft(inferred, left, right.anyOf) : ExtendsUnionLeft(inferred, left, [right]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/unknown.mjs
function ExtendsUnknown(inferred, left, right) {
  return IsInfer(right) ? ExtendsRight(inferred, left, right) : IsAny(right) ? ExtendsTrue(inferred) : IsUnknown(right) ? ExtendsTrue(inferred) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/void.mjs
function ExtendsVoid(inferred, left, right) {
  return IsVoid(right) ? ExtendsTrue(inferred) : ExtendsRight(inferred, left, right);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/extends_left.mjs
function ExtendsLeft(inferred, left, right) {
  return IsAny(left) ? ExtendsAny(inferred, left, right) : IsArray2(left) ? ExtendsArray(inferred, left, left.items, right) : IsBigInt2(left) ? ExtendsBigInt(inferred, left, right) : IsBoolean3(left) ? ExtendsBoolean(inferred, left, right) : IsConstructor2(left) ? ExtendsConstructor(inferred, left.parameters, left.instanceType, right) : IsDependent(left) ? ExtendsDependent(inferred, left.if, left.then, left.else, right) : IsEnum(left) ? ExtendsEnum(inferred, left.enum, right) : IsFunction2(left) ? ExtendsFunction(inferred, left.parameters, left.returnType, right) : IsInteger2(left) ? ExtendsInteger(inferred, left, right) : IsIntersect(left) ? ExtendsIntersect(inferred, left.allOf, right) : IsLiteral(left) ? ExtendsLiteral(inferred, left, right) : IsNever(left) ? ExtendsNever(inferred, left, right) : IsNull2(left) ? ExtendsNull(inferred, left, right) : IsNumber3(left) ? ExtendsNumber(inferred, left, right) : IsObject2(left) ? ExtendsObject(inferred, left.properties, right) : IsRecord(left) ? ExtendsRecord(inferred, RecordPattern(left), RecordValue(left), right) : IsString3(left) ? ExtendsString(inferred, left, right) : IsSymbol2(left) ? ExtendsSymbol(inferred, left, right) : IsTemplateLiteral(left) ? ExtendsTemplateLiteral(inferred, left.pattern, right) : IsTuple(left) ? ExtendsTuple(inferred, left.items, right) : IsUndefined2(left) ? ExtendsUndefined(inferred, left, right) : IsUnion(left) ? ExtendsUnion2(inferred, left.anyOf, right) : IsUnknown(left) ? ExtendsUnknown(inferred, left, right) : IsVoid(left) ? ExtendsVoid(inferred, left, right) : ExtendsFalse();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/interface/instantiate.mjs
function InterfaceOperation(heritage, properties) {
  const result = EvaluateIntersect([...heritage, _Object_(properties)]);
  return result;
}
function InterfaceAction(heritage, properties, options) {
  const result = CanInstantiate(heritage) ? Update(InterfaceOperation(heritage, properties), {}, options) : InterfaceDeferred(heritage, properties, options);
  return result;
}
function InterfaceInstantiate(context, state, heritage, properties, options) {
  const instantiatedHeritage = InstantiateTypes(context, state, heritage);
  const instantiatedProperties = InstantiateProperties(context, state, properties);
  return InterfaceAction(instantiatedHeritage, instantiatedProperties, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/interface.mjs
function InterfaceDeferred(heritage, properties, options = {}) {
  return Deferred("Interface", [heritage, properties], options);
}
function IsInterfaceDeferred(value) {
  return IsSchema(value) && HasPropertyKey(value, "action") && IsEqual(value.action, "Interface");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/cyclic/check.mjs
function FromRef(stack, context, ref) {
  return stack.includes(ref) ? true : FromType3([...stack, ref], context, context[ref]);
}
function FromProperties(stack, context, properties) {
  const types = PropertyValues(properties);
  return FromTypes2(stack, context, types);
}
function FromTypes2(stack, context, types) {
  return ShiftLeft(types, (left, right) => FromType3(stack, context, left) ? true : FromTypes2(stack, context, right), () => false);
}
function FromType3(stack, context, type) {
  return IsRef(type) ? FromRef(stack, context, type.$ref) : IsArray2(type) ? FromType3(stack, context, type.items) : IsConstructor2(type) ? FromTypes2(stack, context, [...type.parameters, type.instanceType]) : IsFunction2(type) ? FromTypes2(stack, context, [...type.parameters, type.returnType]) : IsInterfaceDeferred(type) ? FromProperties(stack, context, type.parameters[1]) : IsIntersect(type) ? FromTypes2(stack, context, type.allOf) : IsObject2(type) ? FromProperties(stack, context, type.properties) : IsUnion(type) ? FromTypes2(stack, context, type.anyOf) : IsTuple(type) ? FromTypes2(stack, context, type.items) : IsRecord(type) ? FromType3(stack, context, RecordValue(type)) : false;
}
function CyclicCheck(stack, context, type) {
  const result = FromType3(stack, context, type);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/cyclic/candidates.mjs
function ResolveCandidateKeys(context, keys) {
  return keys.reduce((result, left) => {
    return CyclicCheck([left], context, context[left]) ? [...result, left] : result;
  }, []);
}
function CyclicCandidates(context) {
  const keys = PropertyKeys(context);
  const result = ResolveCandidateKeys(context, keys);
  return result;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/cyclic/dependencies.mjs
function FromRef2(context, ref, result) {
  return result.includes(ref) ? result : (ref in context) ? FromType4(context, context[ref], [...result, ref]) : Unreachable();
}
function FromProperties2(context, properties, result) {
  const types = PropertyValues(properties);
  return FromTypes3(context, types, result);
}
function FromTypes3(context, types, result) {
  return types.reduce((result, left) => {
    return FromType4(context, left, result);
  }, result);
}
function FromType4(context, type, result) {
  return IsRef(type) ? FromRef2(context, type.$ref, result) : IsArray2(type) ? FromType4(context, type.items, result) : IsConstructor2(type) ? FromTypes3(context, [...type.parameters, type.instanceType], result) : IsFunction2(type) ? FromTypes3(context, [...type.parameters, type.returnType], result) : IsInterfaceDeferred(type) ? FromProperties2(context, type.parameters[1], result) : IsIntersect(type) ? FromTypes3(context, type.allOf, result) : IsObject2(type) ? FromProperties2(context, type.properties, result) : IsUnion(type) ? FromTypes3(context, type.anyOf, result) : IsTuple(type) ? FromTypes3(context, type.items, result) : IsRecord(type) ? FromType4(context, RecordValue(type), result) : result;
}
function CyclicDependencies(context, key, type) {
  const result = FromType4(context, type, [key]);
  return result;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/cyclic/extends.mjs
function FromRef3(_ref) {
  return Any();
}
function FromProperties3(properties) {
  return Keys(properties).reduce((result, key) => {
    return { ...result, [key]: FromType5(properties[key]) };
  }, {});
}
function FromTypes4(types) {
  return types.reduce((result, left) => {
    return [...result, FromType5(left)];
  }, []);
}
function FromType5(type) {
  return IsRef(type) ? FromRef3(type.$ref) : IsArray2(type) ? _Array_(FromType5(type.items), ArrayOptions(type)) : IsConstructor2(type) ? Constructor(FromTypes4(type.parameters), FromType5(type.instanceType)) : IsFunction2(type) ? _Function_(FromTypes4(type.parameters), FromType5(type.returnType)) : IsIntersect(type) ? Intersect(FromTypes4(type.allOf)) : IsObject2(type) ? _Object_(FromProperties3(type.properties)) : IsRecord(type) ? Record(RecordKey(type), FromType5(RecordValue(type))) : IsUnion(type) ? Union(FromTypes4(type.anyOf)) : IsTuple(type) ? Tuple(FromTypes4(type.items)) : type;
}
function CyclicAnyFromParameters(defs, ref) {
  return ref in defs ? FromType5(defs[ref]) : Unknown();
}
function CyclicExtends(type) {
  return CyclicAnyFromParameters(type.$defs, type.$ref);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/cyclic/instantiate.mjs
function CyclicInterface(context, heritage, properties) {
  const instantiatedHeritage = InstantiateTypes(context, State([], []), heritage);
  const instantiatedProperties = InstantiateProperties({}, State([], []), properties);
  const evaluatedInterface = EvaluateIntersect([...instantiatedHeritage, _Object_(instantiatedProperties)]);
  return evaluatedInterface;
}
function CyclicDefinitions(context, dependencies) {
  const keys = Keys(context).filter((key) => dependencies.includes(key));
  return keys.reduce((result, key) => {
    const type = context[key];
    const instantiatedType = IsInterfaceDeferred(type) ? CyclicInterface(context, type.parameters[0], type.parameters[1]) : type;
    return { ...result, [key]: instantiatedType };
  }, {});
}
function InstantiateCyclic(context, ref, type) {
  const dependencies = CyclicDependencies(context, ref, type);
  const definitions = CyclicDefinitions(context, dependencies);
  const result = Cyclic(definitions, ref);
  return result;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/cyclic/target.mjs
function Resolve(defs, ref) {
  return ref in defs ? IsRef(defs[ref]) ? Resolve(defs, defs[ref].$ref) : defs[ref] : Never();
}
function CyclicTarget(defs, ref) {
  const result = Resolve(defs, ref);
  return result;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/extends/extends.mjs
function Canonical(type) {
  return IsCyclic(type) ? CyclicExtends(type) : IsUnsafe(type) ? Unknown() : type;
}
function Extends(inferred, left, right) {
  const canonicalLeft = Canonical(left);
  const canonicalRight = Canonical(right);
  return ExtendsLeft(inferred, canonicalLeft, canonicalRight);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/compare.mjs
var CompareResultEqual = 0;
var CompareResultDisjoint = 1;
var CompareResultLeftInside = 2;
var CompareResultRightInside = 3;
function Compare(left, right) {
  const extendsCheck = [Extends({}, left, right), Extends({}, right, left)];
  return IsExtendsTrueLike(extendsCheck[0]) && IsExtendsTrueLike(extendsCheck[1]) ? CompareResultEqual : IsExtendsTrueLike(extendsCheck[0]) && IsExtendsFalse(extendsCheck[1]) ? CompareResultLeftInside : IsExtendsFalse(extendsCheck[0]) && IsExtendsTrueLike(extendsCheck[1]) ? CompareResultRightInside : CompareResultDisjoint;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/broaden.mjs
function BroadenFilter(type, types, result = [], all = types) {
  return ShiftLeft(types, (left, right) => {
    const compare = Compare(type, left);
    return IsEqual(compare, CompareResultLeftInside) || IsEqual(compare, CompareResultEqual) ? all : IsEqual(compare, CompareResultDisjoint) ? BroadenFilter(type, right, [...result, left], all) : BroadenFilter(type, right, result, all);
  }, () => [...result, type]);
}
function BroadenType(type, types, result) {
  const evaluated = EvaluateType(type);
  return IsAny(evaluated) ? [evaluated] : IsUnknown(evaluated) ? [evaluated] : IsNever(evaluated) ? BroadenTypes(types, result) : IsObject2(evaluated) ? BroadenTypes(types, [...result, evaluated]) : BroadenTypes(types, BroadenFilter(evaluated, result));
}
function BroadenTypes(types, result = []) {
  return ShiftLeft(types, (left, right) => BroadenType(left, right, result), () => result);
}
function Broaden(types) {
  const broadened = BroadenTypes(types);
  const flattened = Flatten(broadened);
  return flattened;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/evaluate/instantiate.mjs
function EvaluateAction(type, options) {
  const result = Update(EvaluateType(type), {}, options);
  return result;
}
function EvaluateInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return EvaluateAction(instantiatedType, options);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/call/distribute_arguments.mjs
function CollectDistributionNames(expression, result = []) {
  return IsDeferred(expression) && IsEqual(expression.action, "Conditional") ? IsRef(expression.parameters[0]) ? CollectDistributionNames(expression.parameters[2], CollectDistributionNames(expression.parameters[3], [...result, expression.parameters[0]["$ref"]])) : CollectDistributionNames(expression.parameters[2], CollectDistributionNames(expression.parameters[3], result)) : IsDeferred(expression) && IsEqual(expression.action, "Mapped") ? IsDeferred(expression.parameters[1]) && IsEqual(expression.parameters[1].action, "KeyOf") && IsRef(expression.parameters[1].parameters[0]) ? [...result, expression.parameters[1].parameters[0]["$ref"]] : result : result;
}
function BuildDistributionArray(parameters, names) {
  return parameters.reduce((result, left) => [...result, names.includes(left.name)], []);
}
function ZipDistributionArray(arguments_, distributionArray, result = []) {
  return ShiftLeft(arguments_, (argumentLeft, argumentRight) => ShiftLeft(distributionArray, (booleanLeft, booleanRight) => ZipDistributionArray(argumentRight, booleanRight, [...result, [booleanLeft, argumentLeft]]), () => result), () => result);
}
function CanonicalArgument(type) {
  return IsTemplateLiteral(type) ? EvaluateTemplateLiteral(type.pattern) : IsEnum(type) ? EvaluateEnum(type.enum) : type;
}
function Expand(type) {
  const canonicalArgument = CanonicalArgument(type);
  return IsUnion(canonicalArgument) ? [...canonicalArgument.anyOf] : [canonicalArgument];
}
function Append(current, type) {
  return current.reduce((result, left) => [...result, [...left, type]], []);
}
function Cross(current, variants) {
  return variants.reduce((result, left) => {
    return [...result, ...Append(current, left)];
  }, []);
}
function Distribute2(zipped) {
  return zipped.reduce((result, left) => {
    return IsEqual(left[0], true) ? Cross(result, Expand(left[1])) : Cross(result, [left[1]]);
  }, [[]]);
}
function DistributeArguments(parameters, arguments_, expression) {
  const distributionNames = CollectDistributionNames(expression);
  const distributionArray = BuildDistributionArray(parameters, distributionNames);
  const zippedArguments = ZipDistributionArray(arguments_, distributionArray);
  return IsDeferred(expression) && IsEqual(expression.action, "Conditional") ? Distribute2(zippedArguments) : IsDeferred(expression) && IsEqual(expression.action, "Mapped") ? Distribute2(zippedArguments) : [arguments_];
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/call/resolve_target.mjs
function FromNotResolvable() {
  return ["(not-resolvable)", Never()];
}
function FromNotGeneric() {
  return ["(not-generic)", Never()];
}
function FromGeneric(name, parameters, expression) {
  return [name, Generic(parameters, expression)];
}
function FromRef4(context, ref, arguments_) {
  return ref in context ? FromType6(context, ref, context[ref], arguments_) : FromNotResolvable();
}
function FromType6(context, name, target, arguments_) {
  return IsGeneric(target) ? FromGeneric(name, target.parameters, target.expression) : IsRef(target) ? FromRef4(context, target.$ref, arguments_) : FromNotGeneric();
}
function ResolveTarget(context, target, arguments_) {
  return FromType6(context, "(anonymous)", target, arguments_);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/call/resolve_arguments.mjs
function AssertArgumentExtends(name, type, extends_) {
  if (IsInfer(type) || IsCall(type) || IsExtendsTrueLike(Extends({}, type, extends_)))
    return;
  const cause = { parameter: name, expect: extends_, actual: type };
  throw new Error(`Argument for parameter ${name} does not satisfy constraint`, { cause });
}
function BindArgument(context, state, name, extends_, type) {
  const instantiatedArgument = InstantiateType(context, state, type);
  AssertArgumentExtends(name, instantiatedArgument, extends_);
  return Assign(context, { [name]: instantiatedArgument });
}
function BindArguments(context, state, parameterLeft, parameterRight, arguments_) {
  const instantiatedExtends = InstantiateType(context, State(state.callstack, []), parameterLeft.extends);
  const instantiatedEquals = InstantiateType(context, State(state.callstack, []), parameterLeft.equals);
  return ShiftLeft(arguments_, (left, right) => BindParameters(BindArgument(context, state, parameterLeft["name"], instantiatedExtends, left), state, parameterRight, right), () => BindParameters(BindArgument(context, state, parameterLeft["name"], instantiatedExtends, instantiatedEquals), state, parameterRight, []));
}
function BindParameters(context, state, parameters, arguments_) {
  return ShiftLeft(parameters, (left, right) => BindArguments(context, state, left, right, arguments_), () => context);
}
function ResolveArgumentsContext(context, state, parameters, arguments_) {
  return BindParameters(context, state, parameters, arguments_);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/call/instantiate.mjs
var instantiationDepth = 0;
var instantiationCount = 0;
function InstantiationAssert() {
  if (IsLessThan(instantiationCount, Get().maxInstantiationCount))
    return;
  throw Error("Type instantiation is excessively deep and possibly infinite");
}
function InstantiationIncrement() {
  InstantiationAssert();
  instantiationCount++;
  instantiationDepth++;
}
function InstantiationDecrement() {
  instantiationDepth--;
  if (IsEqual(instantiationDepth, 0))
    instantiationCount = 0;
}
function Peek(state) {
  const result = IsGreaterThan(state.callstack.length, 0) ? state.callstack[state.callstack.length - 1] : "";
  return result;
}
function IsTailReturn(state, name) {
  const result = IsEqual(Peek(state), name);
  return result;
}
function IsTailCall(returnType, name) {
  const result = IsCall(returnType) && IsRef(returnType.target) && IsEqual(name, returnType["target"]["$ref"]);
  return result;
}
function CallDispatch(context, state, target, parameters, expression, arguments_) {
  InstantiationIncrement();
  try {
    const argumentsContext = ResolveArgumentsContext(context, state, parameters, arguments_);
    const returnType = InstantiateType(argumentsContext, State([...state["callstack"], target["$ref"]], state["visited"]), expression);
    const tailArguments = IsCall(returnType) ? InstantiateTypes(argumentsContext, State([], []), returnType.arguments) : [];
    return IsTailCall(returnType, target["$ref"]) ? CallDispatch(context, State([], []), target, parameters, expression, tailArguments) : InstantiateType(argumentsContext, State([], []), returnType);
  } finally {
    InstantiationDecrement();
  }
}
function CallDistributed(context, state, target, parameters, expression, distributedArguments) {
  return distributedArguments.reduce((result, arguments_) => {
    const returnType = CallDispatch(context, state, target, parameters, expression, arguments_);
    return [...result, returnType];
  }, []);
}
function CallImmediate(context, state, target, parameters, expression, arguments_) {
  const distributedArguments = DistributeArguments(parameters, arguments_, expression);
  const returnTypes = CallDistributed(context, state, target, parameters, expression, distributedArguments);
  const result = IsEqual(returnTypes.length, 1) ? returnTypes[0] : EvaluateUnion(returnTypes);
  return result;
}
function CallInstantiate(context, state, target, arguments_) {
  const instantiatedArguments = InstantiateTypes(context, state, arguments_);
  const resolved = ResolveTarget(context, target, arguments_);
  const name = resolved[0];
  const type = resolved[1];
  const result = IsGeneric(type) ? IsTailReturn(state, name) ? CallConstruct(Ref(name), instantiatedArguments) : CallImmediate(context, state, Ref(name), type.parameters, type.expression, instantiatedArguments) : CallConstruct(target, instantiatedArguments);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/types/call.mjs
function CallConstruct(target, arguments_) {
  return Create({ ["~kind"]: "Call" }, { type: "call", target, arguments: arguments_ }, {});
}
function IsCall(value) {
  return IsKind(value, "Call");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/immutable/instantiate_remove.mjs
function RemoveImmutableOperation(type) {
  return Discard(type, ["~immutable"]);
}
function RemoveImmutableAction(type, options) {
  const result = Update(RemoveImmutableOperation(type), {}, options);
  return result;
}
function RemoveImmutableInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return RemoveImmutableAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/intrinsics/mapping.mjs
function ApplyMapping(mapping, value) {
  return mapping(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/intrinsics/from_literal.mjs
function FromLiteral3(mapping, value) {
  return IsString(value) ? Literal(ApplyMapping(mapping, value)) : Literal(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/intrinsics/from_template_literal.mjs
function FromTemplateLiteral(mapping, pattern) {
  const evaluated = EvaluateTemplateLiteral(pattern);
  const result = FromType7(mapping, evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/intrinsics/from_union.mjs
function FromUnion2(mapping, types) {
  const result = types.map((type) => FromType7(mapping, type));
  return Union(result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/intrinsics/from_type.mjs
function FromType7(mapping, type) {
  return IsLiteral(type) ? FromLiteral3(mapping, type.const) : IsTemplateLiteral(type) ? FromTemplateLiteral(mapping, type.pattern) : IsUnion(type) ? FromUnion2(mapping, type.anyOf) : type;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/capitalize.mjs
function CapitalizeDeferred(type, options = {}) {
  return Deferred("Capitalize", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/lowercase.mjs
function LowercaseDeferred(type, options = {}) {
  return Deferred("Lowercase", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/uncapitalize.mjs
function UncapitalizeDeferred(type, options = {}) {
  return Deferred("Uncapitalize", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/uppercase.mjs
function UppercaseDeferred(type, options = {}) {
  return Deferred("Uppercase", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/intrinsics/instantiate.mjs
var CapitalizeMapping = (input) => input[0].toUpperCase() + input.slice(1);
var LowercaseMapping = (input) => input.toLowerCase();
var UncapitalizeMapping = (input) => input[0].toLowerCase() + input.slice(1);
var UppercaseMapping = (input) => input.toUpperCase();
function CapitalizeAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType7(CapitalizeMapping, type), {}, options) : CapitalizeDeferred(type, options);
  return result;
}
function LowercaseAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType7(LowercaseMapping, type), {}, options) : LowercaseDeferred(type, options);
  return result;
}
function UncapitalizeAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType7(UncapitalizeMapping, type), {}, options) : UncapitalizeDeferred(type, options);
  return result;
}
function UppercaseAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType7(UppercaseMapping, type), {}, options) : UppercaseDeferred(type, options);
  return result;
}
function CapitalizeInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return CapitalizeAction(instantiatedType, options);
}
function LowercaseInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return LowercaseAction(instantiatedType, options);
}
function UncapitalizeInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return UncapitalizeAction(instantiatedType, options);
}
function UppercaseInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return UppercaseAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/conditional.mjs
function ConditionalDeferred(left, right, true_, false_, options = {}) {
  return Deferred("Conditional", [left, right, true_, false_], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/conditional/instantiate.mjs
function ConditionalOperation(context, state, left, right, true_, false_) {
  const extendsResult = Extends(context, left, right);
  return IsExtendsUnion(extendsResult) ? Union([InstantiateType(extendsResult.inferred, state, true_), InstantiateType(context, state, false_)]) : IsExtendsTrue(extendsResult) ? InstantiateType(extendsResult.inferred, state, true_) : InstantiateType(context, state, false_);
}
function ConditionalAction(context, state, left, right, true_, false_, options) {
  const result = CanInstantiate([left, right]) ? Update(ConditionalOperation(context, state, left, right, true_, false_), {}, options) : ConditionalDeferred(left, right, true_, false_, options);
  return result;
}
function ConditionalInstantiate(context, state, left, right, true_, false_, options) {
  const instantiatedLeft = InstantiateType(context, state, left);
  const instantiatedRight = InstantiateType(context, state, right);
  return ConditionalAction(context, state, instantiatedLeft, instantiatedRight, true_, false_, options);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/constructor_parameters.mjs
function ConstructorParametersDeferred(type, options = {}) {
  return Deferred("ConstructorParameters", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/constructor_parameters/instantiate.mjs
function ConstructorParametersOperation(type) {
  const parameters = IsConstructor2(type) ? type["parameters"] : [];
  const instantiatedParameters = InstantiateElements({}, State([], []), parameters);
  const result = Tuple(instantiatedParameters);
  return result;
}
function ConstructorParametersAction(type, options) {
  const result = CanInstantiate([type]) ? Update(ConstructorParametersOperation(type), {}, options) : ConstructorParametersDeferred(type, options);
  return result;
}
function ConstructorParametersInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return ConstructorParametersAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/exclude.mjs
function ExcludeDeferred(left, right, options = {}) {
  return Deferred("Exclude", [left, right], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/exclude/instantiate.mjs
function ExcludeAction(left, right, options) {
  const result = CanInstantiate([left, right]) ? Update(ExcludeOperation(left, right), {}, options) : ExcludeDeferred(left, right, options);
  return result;
}
function ExcludeInstantiate(context, state, left, right, options) {
  const instantiatedLeft = InstantiateType(context, state, left);
  const instantiatedRight = InstantiateType(context, state, right);
  return ExcludeAction(instantiatedLeft, instantiatedRight, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/extract.mjs
function ExtractDeferred(left, right, options = {}) {
  return Deferred("Extract", [left, right], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/extract/operation.mjs
function ExtractType(left, right) {
  const check = Extends({}, left, right);
  const result = IsExtendsTrueLike(check) ? [left] : [];
  return result;
}
function ExtractUnion(left, right, result = []) {
  return ShiftLeft(left, (head, tail) => ExtractUnion(tail, right, [...result, ...ExtractType(head, right)]), () => result);
}
function ExtractOperation(left, right) {
  const evaluated = EvaluateType(left);
  const canonical = IsUnion(evaluated) ? evaluated.anyOf : [evaluated];
  const remaining = ExtractUnion(canonical, right);
  const result = EvaluateUnion(remaining);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/extract/instantiate.mjs
function ExtractAction(left, right, options) {
  const result = CanInstantiate([left, right]) ? Update(ExtractOperation(left, right), {}, options) : ExtractDeferred(left, right, options);
  return result;
}
function ExtractInstantiate(context, state, left, right, options) {
  const instantiatedLeft = InstantiateType(context, state, left);
  const instantiatedRight = InstantiateType(context, state, right);
  return ExtractAction(instantiatedLeft, instantiatedRight, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/indexed.mjs
function IndexDeferred(type, indexer, options = {}) {
  return Deferred("Index", [type, indexer], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_cyclic.mjs
function FromCyclic(defs, ref) {
  const target = CyclicTarget(defs, ref);
  const result = FromType8(target);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_dependent.mjs
function FromDependent(if_, then_, else_) {
  const evaluated = EvaluateDependent(if_, then_, else_);
  const result = FromType8(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_intersect.mjs
function CollapseIntersectProperties(left, right) {
  const leftKeys = Keys(left).filter((key) => !HasPropertyKey(right, key));
  const rightKeys = Keys(right).filter((key) => !HasPropertyKey(left, key));
  const sharedKeys = Keys(left).filter((key) => HasPropertyKey(right, key));
  const leftProperties = leftKeys.reduce((result, key) => ({ ...result, [key]: left[key] }), {});
  const rightProperties = rightKeys.reduce((result, key) => ({ ...result, [key]: right[key] }), {});
  const sharedProperties = sharedKeys.reduce((result, key) => ({ ...result, [key]: EvaluatePropertyIntersect(left[key], right[key]) }), {});
  const unique = Assign(leftProperties, rightProperties);
  const shared = Assign(unique, sharedProperties);
  return shared;
}
function FromIntersect(types) {
  return types.reduce((result, left) => {
    return CollapseIntersectProperties(result, FromType8(left));
  }, {});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_object.mjs
function FromObject3(properties) {
  return properties;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_tuple.mjs
function FromTuple(types) {
  const object = TupleToObject(Tuple(types));
  const result = FromType8(object);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_union.mjs
function CollapseUnionProperties(left, right) {
  const sharedKeys = Keys(left).filter((key) => (key in right));
  const result = sharedKeys.reduce((result, key) => {
    return { ...result, [key]: EvaluatePropertyUnion(left[key], right[key]) };
  }, {});
  return result;
}
function ReduceVariants(types, result) {
  return ShiftLeft(types, (left, right) => ReduceVariants(right, CollapseUnionProperties(result, FromType8(left))), () => result);
}
function FromUnion3(types) {
  return ShiftLeft(types, (left, right) => ReduceVariants(right, FromType8(left)), () => Unreachable());
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/from_type.mjs
function FromType8(type) {
  return IsCyclic(type) ? FromCyclic(type.$defs, type.$ref) : IsDependent(type) ? FromDependent(type.if, type.then, type.else) : IsIntersect(type) ? FromIntersect(type.allOf) : IsUnion(type) ? FromUnion3(type.anyOf) : IsTuple(type) ? FromTuple(type.items) : IsObject2(type) ? FromObject3(type.properties) : {};
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/object/collapse.mjs
function CollapseToObject(type) {
  const properties = FromType8(type);
  const result = _Object_(properties);
  return result;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/helpers/keys.mjs
var integerKeyPattern = new RegExp("^(?:0|[1-9][0-9]*)$");
function ConvertToIntegerKey(value) {
  const normal = `${value}`;
  return integerKeyPattern.test(normal) ? parseInt(normal) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexed/from_array.mjs
function NormalizeLiteral(value) {
  return Literal(ConvertToIntegerKey(value));
}
function NormalizeIndexerTypes(types) {
  return types.map((type) => NormalizeIndexer(type));
}
function NormalizeIndexer(type) {
  return IsIntersect(type) ? Intersect(NormalizeIndexerTypes(type.allOf)) : IsUnion(type) ? Union(NormalizeIndexerTypes(type.anyOf)) : IsLiteral(type) ? NormalizeLiteral(type.const) : type;
}
function FromArray2(type, indexer) {
  const normalizedIndexer = NormalizeIndexer(indexer);
  const check = Extends({}, normalizedIndexer, Number2());
  const result = IsExtendsTrueLike(check) ? type : IsLiteral(indexer) && IsEqual(indexer.const, "length") ? Number2() : Never();
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_cyclic.mjs
function FromCyclic2(defs, ref) {
  const target = CyclicTarget(defs, ref);
  const result = FromType9(target);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_dependent.mjs
function FromDependent2(if_, then_, else_) {
  const evaluated = EvaluateDependent(if_, then_, else_);
  const result = FromType9(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_enum.mjs
function FromEnum(values) {
  const evaluated = EvaluateEnum(values);
  const result = FromType9(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_intersect.mjs
function FromIntersect2(types) {
  const evaluated = EvaluateIntersect(types);
  const result = FromType9(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_literal.mjs
function FromLiteral4(value) {
  const result = [`${value}`];
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_template_literal.mjs
function FromTemplateLiteral2(pattern) {
  const evaluated = EvaluateTemplateLiteral(pattern);
  const result = FromType9(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_union.mjs
function FromUnion4(types) {
  return types.reduce((result, left) => {
    return [...result, ...FromType9(left)];
  }, []);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/from_type.mjs
function FromType9(type) {
  return IsCyclic(type) ? FromCyclic2(type.$defs, type.$ref) : IsDependent(type) ? FromDependent2(type.if, type.then, type.else) : IsEnum(type) ? FromEnum(type.enum) : IsIntersect(type) ? FromIntersect2(type.allOf) : IsLiteral(type) ? FromLiteral4(type.const) : IsTemplateLiteral(type) ? FromTemplateLiteral2(type.pattern) : IsUnion(type) ? FromUnion4(type.anyOf) : [];
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/to_indexable_keys.mjs
function ToIndexableKeys(type) {
  const result = FromType9(type);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/this/expand_this.mjs
function FromTypes5(properties, types) {
  return types.map((type) => FromType10(properties, type));
}
function FromType10(properties, type) {
  return IsArray2(type) ? _Array_(FromType10(properties, type.items)) : IsConstructor2(type) ? Constructor(FromTypes5(properties, type.parameters), FromType10(properties, type.instanceType)) : IsFunction2(type) ? _Function_(FromTypes5(properties, type.parameters), FromType10(properties, type.returnType)) : IsTuple(type) ? Tuple(FromTypes5(properties, type.items)) : IsUnion(type) ? Union(FromTypes5(properties, type.anyOf)) : IsIntersect(type) ? Intersect(FromTypes5(properties, type.allOf)) : IsThis(type) ? _Object_(properties) : type;
}
function ExpandThis(properties, type) {
  const result = FromType10(properties, type);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexed/from_object.mjs
function IndexProperty(properties, key) {
  const selectedType = key in properties ? properties[key] : Never();
  const result = ExpandThis(properties, selectedType);
  return result;
}
function IndexProperties(properties, keys) {
  return keys.reduce((result, left) => {
    return [...result, IndexProperty(properties, left)];
  }, []);
}
function FromIndexer(properties, indexer) {
  const keys = ToIndexableKeys(indexer);
  const variants = IndexProperties(properties, keys);
  const result = EvaluateUnion(variants);
  return result;
}
var NumericKeyPattern = new RegExp(IntegerKey);
function NumericKeys(keys) {
  const result = keys.filter((key) => NumericKeyPattern.test(key));
  return result;
}
function FromIndexerNumber(properties) {
  const keys = PropertyKeys(properties);
  const numericKeys = NumericKeys(keys);
  const variants = IndexProperties(properties, numericKeys);
  const result = EvaluateUnion(variants);
  return result;
}
function FromObject4(properties, indexer) {
  const result = IsNumber3(indexer) ? FromIndexerNumber(properties) : FromIndexer(properties, indexer);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexed/array_indexer.mjs
function ConvertLiteral(value) {
  return Literal(ConvertToIntegerKey(value));
}
function ArrayIndexerTypes(types) {
  return types.map((type) => FormatArrayIndexer(type));
}
function FormatArrayIndexer(type) {
  return IsIntersect(type) ? Intersect(ArrayIndexerTypes(type.allOf)) : IsUnion(type) ? Union(ArrayIndexerTypes(type.anyOf)) : IsLiteral(type) ? ConvertLiteral(type.const) : type;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexed/from_tuple.mjs
function IndexElementsWithIndexer(types, indexer) {
  return types.reduceRight((result, right, index) => {
    const check = Extends({}, Literal(index), indexer);
    return IsExtendsTrueLike(check) ? [right, ...result] : result;
  }, []);
}
function FromTupleWithIndexer(types, indexer) {
  const formattedArrayIndexer = FormatArrayIndexer(indexer);
  const elements = IndexElementsWithIndexer(types, formattedArrayIndexer);
  return EvaluateUnionFast(elements);
}
function FromTupleWithoutIndexer(types) {
  return EvaluateUnionFast(types);
}
function FromTuple2(types, indexer) {
  return IsLiteral(indexer) && IsEqual(indexer.const, "length") ? Literal(types.length) : IsNumber3(indexer) || IsInteger2(indexer) ? FromTupleWithoutIndexer(types) : FromTupleWithIndexer(types, indexer);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexed/from_type.mjs
function FromType11(type, indexer) {
  return IsArray2(type) ? FromArray2(type.items, indexer) : IsObject2(type) ? FromObject4(type.properties, indexer) : IsTuple(type) ? FromTuple2(type.items, indexer) : Never();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexed/instantiate.mjs
function NormalizeType(type) {
  const result = IsCyclic(type) || IsDependent(type) || IsIntersect(type) || IsUnion(type) ? CollapseToObject(type) : type;
  return result;
}
function IndexAction(type, indexer, options) {
  const result = CanInstantiate([type, indexer]) ? Update(FromType11(NormalizeType(type), indexer), {}, options) : IndexDeferred(type, indexer, options);
  return result;
}
function IndexInstantiate(context, state, type, indexer, options) {
  const instantiatedType = InstantiateType(context, state, type);
  const instantiatedIndexer = InstantiateType(context, state, indexer);
  return IndexAction(instantiatedType, instantiatedIndexer, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/instance_type.mjs
function InstanceTypeDeferred(type, options = {}) {
  return Deferred("InstanceType", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/instance_type/instantiate.mjs
function InstanceTypeOperation(type) {
  return IsConstructor2(type) ? type["instanceType"] : Never();
}
function InstanceTypeAction(type, options) {
  const result = CanInstantiate([type]) ? Update(InstanceTypeOperation(type), {}, options) : InstanceTypeDeferred(type, options);
  return result;
}
function InstanceTypeInstantiate(context, state, type, options = {}) {
  const instantiatedType = InstantiateType(context, state, type);
  return InstanceTypeAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/keyof.mjs
function KeyOfDeferred(type, options = {}) {
  return Deferred("KeyOf", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/from_any.mjs
function FromAny() {
  return Union([Number2(), String2(), Symbol2()]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/from_array.mjs
function FromArray3(_type) {
  return Number2();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/from_object.mjs
function FromPropertyKeys(keys) {
  const result = keys.reduce((result, left) => {
    return IsLiteralValue(left) ? [...result, Literal(ConvertToIntegerKey(left))] : Unreachable();
  }, []);
  return result;
}
function FromObject5(properties) {
  const propertyKeys = Keys(properties);
  const variants = FromPropertyKeys(propertyKeys);
  const result = EvaluateUnionFast(variants);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/from_record.mjs
function FromRecord2(type) {
  return RecordKey(type);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/from_tuple.mjs
function FromTuple3(types) {
  const result = types.map((_, index) => Literal(index));
  return EvaluateUnionFast(result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/from_type.mjs
function FromType12(type) {
  return IsAny(type) ? FromAny() : IsArray2(type) ? FromArray3(type.items) : IsObject2(type) ? FromObject5(type.properties) : IsRecord(type) ? FromRecord2(type) : IsTuple(type) ? FromTuple3(type.items) : Never();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/keyof/instantiate.mjs
function NormalizeType2(type) {
  const result = IsCyclic(type) || IsDependent(type) || IsIntersect(type) || IsUnion(type) ? CollapseToObject(type) : type;
  return result;
}
function KeyOfAction(type, options) {
  return CanInstantiate([type]) ? Update(FromType12(NormalizeType2(type)), {}, options) : KeyOfDeferred(type, options);
}
function KeyOfInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return KeyOfAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/mapped.mjs
function MappedDeferred(identifier, type, as, property, options = {}) {
  return Deferred("Mapped", [identifier, type, as, property], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/mapped/mapped_variants.mjs
function FromTemplateLiteral3(pattern) {
  const evaluated = EvaluateTemplateLiteral(pattern);
  const result = FromType13(evaluated);
  return result;
}
function FromUnion5(types) {
  return types.reduce((result, left) => {
    return [...result, ...FromType13(left)];
  }, []);
}
function FromEnum2(values) {
  const evaluated = EvaluateEnum(values);
  const result = FromType13(evaluated);
  return result;
}
function FromLiteral5(value) {
  const result = IsNumber(value) ? [Literal(`${value}`)] : [Literal(value)];
  return result;
}
function FromType13(type) {
  const result = IsEnum(type) ? FromEnum2(type.enum) : IsLiteral(type) ? FromLiteral5(type.const) : IsTemplateLiteral(type) ? FromTemplateLiteral3(type.pattern) : IsUnion(type) ? FromUnion5(type.anyOf) : [type];
  return result;
}
function MappedVariants(type) {
  const result = FromType13(type);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/mapped/mapped_operation.mjs
function CanonicalAs(instantiatedAs) {
  const result = IsTemplateLiteral(instantiatedAs) ? EvaluateTemplateLiteral(instantiatedAs.pattern) : instantiatedAs;
  return result;
}
function MappedVariant(context, state, identifier, variant, as, property) {
  const variantContext = Assign(context, { [identifier["name"]]: variant });
  const instantiatedAs = InstantiateType(variantContext, state, as);
  const canonicalAs = CanonicalAs(instantiatedAs);
  const instantiatedProperty = InstantiateType(variantContext, state, property);
  return IsLiteralNumber(canonicalAs) || IsLiteralString(canonicalAs) ? { [canonicalAs.const]: instantiatedProperty } : {};
}
function MappedProperties(context, state, identifier, variants, as, property) {
  return variants.reduce((result, left) => {
    return [...result, MappedVariant(context, state, identifier, left, as, property)];
  }, []);
}
function MappedObjects(properties) {
  return properties.reduce((result, left) => {
    return [...result, _Object_(left)];
  }, []);
}
function MappedOperation(context, state, identifier, type, as, property) {
  const variants = MappedVariants(type);
  const mappedProperties = MappedProperties(context, state, identifier, variants, as, property);
  const mappedObjects = MappedObjects(mappedProperties);
  const result = EvaluateIntersect(mappedObjects);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/mapped/instantiate.mjs
function MappedAction(context, state, identifier, type, as, property, options) {
  const result = CanInstantiate([type]) ? Update(MappedOperation(context, state, identifier, type, as, property), {}, options) : MappedDeferred(identifier, type, as, property, options);
  return result;
}
function MappedInstantiate(context, state, identifier, type, as, property, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return MappedAction(context, state, identifier, instantiatedType, as, property, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/module/instantiate.mjs
function InstantiateCyclics(context, declarations, cyclicKeys) {
  const declarationContext = Assign(context, declarations);
  const declarationKeys = Keys(declarations).filter((key) => cyclicKeys.includes(key));
  return declarationKeys.reduce((result, key) => {
    return { ...result, [key]: InstantiateCyclic(declarationContext, key, declarations[key]) };
  }, {});
}
function InstantiateNonCyclics(context, declarations, cyclicKeys) {
  const declarationContext = Assign(context, declarations);
  const declarationKeys = Keys(declarations).filter((key) => !cyclicKeys.includes(key));
  return declarationKeys.reduce((result, key) => {
    return { ...result, [key]: InstantiateType(declarationContext, State([], []), declarations[key]) };
  }, {});
}
function InstantiateModule(context, declarations, options) {
  const cyclicCandidates = CyclicCandidates(declarations);
  const instantiatedCyclics = InstantiateCyclics(context, declarations, cyclicCandidates);
  const instantiatedNonCyclics = InstantiateNonCyclics(context, declarations, cyclicCandidates);
  const instantiatedModule = { ...instantiatedCyclics, ...instantiatedNonCyclics };
  return Update(instantiatedModule, {}, options);
}
function ModuleInstantiate(context, _state, declarations, options) {
  const instantiatedModule = InstantiateModule(context, declarations, options);
  return instantiatedModule;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/non_nullable.mjs
function NonNullableDeferred(type, options = {}) {
  return Deferred("NonNullable", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/non_nullable/instantiate.mjs
function NonNullableOperation(type) {
  const excluded = Union([Null(), Undefined()]);
  return ExcludeAction(type, excluded, {});
}
function NonNullableAction(type, options) {
  const result = CanInstantiate([type]) ? Update(NonNullableOperation(type), {}, options) : NonNullableDeferred(type, options);
  return result;
}
function NonNullableInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return NonNullableAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/omit.mjs
function OmitDeferred(type, indexer, options = {}) {
  return Deferred("Omit", [type, indexer], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/indexable/to_indexable.mjs
function ToIndexable(type) {
  const collapsed = CollapseToObject(type);
  const result = IsObject2(collapsed) ? collapsed.properties : Unreachable();
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/omit/from_type.mjs
function FromKeys(properties, keys) {
  const result = Keys(properties).reduce((result, key) => {
    return keys.includes(key) ? result : { ...result, [key]: properties[key] };
  }, {});
  return result;
}
function FromType14(type, indexer) {
  const indexable = ToIndexable(type);
  const indexableKeys = ToIndexableKeys(indexer);
  const omitted = FromKeys(indexable, indexableKeys);
  const result = _Object_(omitted);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/omit/instantiate.mjs
function OmitAction(type, indexer, options) {
  const result = CanInstantiate([type, indexer]) ? Update(FromType14(type, indexer), {}, options) : OmitDeferred(type, indexer, options);
  return result;
}
function OmitInstantiate(context, state, type, indexer, options) {
  const instantiatedType = InstantiateType(context, state, type);
  const instantiatedIndexer = InstantiateType(context, state, indexer);
  return OmitAction(instantiatedType, instantiatedIndexer, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/parameters.mjs
function ParametersDeferred(type, options = {}) {
  return Deferred("Parameters", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/parameters/instantiate.mjs
function ParametersOperation(type) {
  const parameters = IsFunction2(type) ? type["parameters"] : [];
  const instantiatedParameters = InstantiateElements({}, State([], []), parameters);
  const result = Tuple(instantiatedParameters);
  return result;
}
function ParametersAction(type, options) {
  const result = CanInstantiate([type]) ? Update(ParametersOperation(type), {}, options) : ParametersDeferred(type, options);
  return result;
}
function ParametersInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return ParametersAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/partial.mjs
function PartialDeferred(type, options = {}) {
  return Deferred("Partial", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/from_cyclic.mjs
function FromCyclic3(defs, ref) {
  const target = CyclicTarget(defs, ref);
  const partial = FromType15(target);
  const result = Cyclic(Assign(defs, { [ref]: partial }), ref);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/from_dependent.mjs
function FromDependent3(if_, then_, else_) {
  const evaluated = EvaluateDependent(if_, then_, else_);
  const result = FromType15(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/from_intersect.mjs
function FromIntersect3(types) {
  const evaluated = EvaluateIntersect(types);
  const result = FromType15(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/from_union.mjs
function FromUnion6(types) {
  const result = types.map((type) => FromType15(type));
  return Union(result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/from_object.mjs
function FromObject6(properties) {
  const mapped = Keys(properties).reduce((result, left) => {
    return { ...result, [left]: AddOptional(properties[left]) };
  }, {});
  const result = _Object_(mapped);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/from_type.mjs
function FromType15(type) {
  return IsCyclic(type) ? FromCyclic3(type.$defs, type.$ref) : IsDependent(type) ? FromDependent3(type.if, type.then, type.else) : IsIntersect(type) ? FromIntersect3(type.allOf) : IsUnion(type) ? FromUnion6(type.anyOf) : IsObject2(type) ? FromObject6(type.properties) : _Object_({});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/partial/instantiate.mjs
function PartialAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType15(type), {}, options) : PartialDeferred(type, options);
  return result;
}
function PartialInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return PartialAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/pick.mjs
function PickDeferred(type, indexer, options = {}) {
  return Deferred("Pick", [type, indexer], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/pick/from_type.mjs
function FromKeys2(properties, keys) {
  const result = Keys(properties).reduce((result, key) => {
    return keys.includes(key) ? Assign(result, { [key]: properties[key] }) : result;
  }, {});
  return result;
}
function FromType16(type, indexer) {
  const indexable = ToIndexable(type);
  const keys = ToIndexableKeys(indexer);
  const applied = FromKeys2(indexable, keys);
  const result = _Object_(applied);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/pick/instantiate.mjs
function PickAction(type, indexer, options) {
  const result = CanInstantiate([type, indexer]) ? Update(FromType16(type, indexer), {}, options) : PickDeferred(type, indexer, options);
  return result;
}
function PickInstantiate(context, state, type, indexer, options) {
  const instantiatedType = InstantiateType(context, state, type);
  const instantiatedIndexer = InstantiateType(context, state, indexer);
  return PickAction(instantiatedType, instantiatedIndexer, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/readonly_object.mjs
function ReadonlyObjectDeferred(type, options = {}) {
  return Deferred("ReadonlyObject", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_array.mjs
function FromArray4(type) {
  const result = AddImmutable(_Array_(type));
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_cyclic.mjs
function FromCyclic4(defs, ref) {
  const target = CyclicTarget(defs, ref);
  const partial = FromType17(target);
  const result = Cyclic(Assign(defs, { [ref]: partial }), ref);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_dependent.mjs
function FromDependent4(if_, then_, else_) {
  const evaluated = EvaluateDependent(if_, then_, else_);
  const result = FromType17(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_intersect.mjs
function FromIntersect4(types) {
  const evaluated = EvaluateIntersect(types);
  const result = FromType17(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_object.mjs
function FromObject7(properties) {
  const mapped = Keys(properties).reduce((result, left) => {
    return { ...result, [left]: AddReadonly(properties[left]) };
  }, {});
  const result = _Object_(mapped);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_tuple.mjs
function FromTuple4(types) {
  const result = AddImmutable(Tuple(types));
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_union.mjs
function FromUnion7(types) {
  const result = types.map((type) => FromType17(type));
  return Union(result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/from_type.mjs
function FromType17(type) {
  return IsArray2(type) ? FromArray4(type.items) : IsCyclic(type) ? FromCyclic4(type.$defs, type.$ref) : IsDependent(type) ? FromDependent4(type.if, type.then, type.else) : IsIntersect(type) ? FromIntersect4(type.allOf) : IsObject2(type) ? FromObject7(type.properties) : IsTuple(type) ? FromTuple4(type.items) : IsUnion(type) ? FromUnion7(type.anyOf) : type;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/readonly_object/instantiate.mjs
function ReadonlyObjectAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType17(type), {}, options) : ReadonlyObjectDeferred(type);
  return result;
}
function ReadonlyObjectInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return ReadonlyObjectAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/ref/instantiate.mjs
function RefInstantiate(context, state, type, ref) {
  return state.visited.includes(ref) ? type : (ref in context) ? InstantiateType(context, State(state["callstack"], [...state["visited"], ref]), context[ref]) : type;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/from_cyclic.mjs
function FromCyclic5(defs, ref) {
  const target = CyclicTarget(defs, ref);
  const partial = FromType18(target);
  const result = Cyclic(Assign(defs, { [ref]: partial }), ref);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/from_dependent.mjs
function FromDependent5(if_, then_, else_) {
  const evaluated = EvaluateDependent(if_, then_, else_);
  const result = FromType18(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/from_intersect.mjs
function FromIntersect5(types) {
  const evaluated = EvaluateIntersect(types);
  const result = FromType18(evaluated);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/from_union.mjs
function FromUnion8(types) {
  const result = types.map((type) => FromType18(type));
  return Union(result);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/_remove_optional.mjs
function RemoveOptional(type, options = {}) {
  return RemoveOptionalAction(type, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/from_object.mjs
function FromObject8(properties) {
  const mapped = Keys(properties).reduce((result, left) => {
    return { ...result, [left]: RemoveOptional(properties[left]) };
  }, {});
  const result = _Object_(mapped);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/from_type.mjs
function FromType18(type) {
  return IsCyclic(type) ? FromCyclic5(type.$defs, type.$ref) : IsDependent(type) ? FromDependent5(type.if, type.then, type.else) : IsIntersect(type) ? FromIntersect5(type.allOf) : IsUnion(type) ? FromUnion8(type.anyOf) : IsObject2(type) ? FromObject8(type.properties) : _Object_({});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/required.mjs
function RequiredDeferred(type, options = {}) {
  return Deferred("Required", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/required/instantiate.mjs
function RequiredAction(type, options) {
  const result = CanInstantiate([type]) ? Update(FromType18(type), {}, options) : RequiredDeferred(type, options);
  return result;
}
function RequiredInstantiate(context, state, type, options) {
  const instaniatedType = InstantiateType(context, state, type);
  return RequiredAction(instaniatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/return_type.mjs
function ReturnTypeDeferred(type, options = {}) {
  return Deferred("ReturnType", [type], options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/return_type/instantiate.mjs
function ReturnTypeOperation(type) {
  return IsFunction2(type) ? type["returnType"] : Never();
}
function ReturnTypeAction(type, options) {
  const result = CanInstantiate([type]) ? Update(ReturnTypeOperation(type), {}, options) : ReturnTypeDeferred(type, options);
  return result;
}
function ReturnTypeInstantiate(context, state, type, options = {}) {
  const instantiatedType = InstantiateType(context, state, type);
  return ReturnTypeAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/with.mjs
function WithDeferred(type, options) {
  return Deferred("With", [type, options], {});
}
function With(type, options) {
  return WithAction(type, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/with/instantiate.mjs
function WithAction(type, options) {
  const result = CanInstantiate([type]) ? Update(type, {}, options) : WithDeferred(type, options);
  return result;
}
function WithInstantiate(context, state, type, options) {
  const instaniatedType = InstantiateType(context, state, type);
  return WithAction(instaniatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/rest/spread.mjs
function SpreadElement(type) {
  const result = IsRest(type) ? IsTuple(type.items) ? RestSpread(type.items.items) : IsInfer(type.items) ? [type] : IsRef(type.items) ? [type] : [Never()] : [type];
  return result;
}
function RestSpread(types) {
  const result = types.reduce((result, left) => {
    return [...result, ...SpreadElement(left)];
  }, []);
  return result;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/instantiate.mjs
function State(callstack, visited) {
  return { callstack, visited };
}
function CanInstantiate(types) {
  return ShiftLeft(types, (left, right) => IsRef(left) ? false : CanInstantiate(right), () => true);
}
function InstantiateProperties(context, state, properties) {
  return Keys(properties).reduce((result, key) => {
    return { ...result, [key]: InstantiateType(context, state, properties[key]) };
  }, {});
}
function InstantiateElements(context, state, types) {
  const elements = InstantiateTypes(context, state, types);
  const result = RestSpread(elements);
  return result;
}
function InstantiateTypes(context, state, types) {
  return types.map((type) => InstantiateType(context, state, type));
}
function WithModifiers(type, instantiatedType) {
  const withOptional = IsOptional(type) ? AddOptionalAction(instantiatedType, {}) : instantiatedType;
  const withReadonly = IsReadonly(type) ? AddReadonlyAction(withOptional, {}) : withOptional;
  const withImmutable = IsImmutable(type) ? AddImmutableAction(withReadonly, {}) : withReadonly;
  return withImmutable;
}
function InstantiateDeferred(context, state, action, parameters, options) {
  return IsEqual(action, "AddImmutable") ? AddImmutableInstantiate(context, state, parameters[0], options) : IsEqual(action, "RemoveImmutable") ? RemoveImmutableInstantiate(context, state, parameters[0], options) : IsEqual(action, "AddReadonly") ? AddReadonlyInstantiate(context, state, parameters[0], options) : IsEqual(action, "RemoveReadonly") ? RemoveReadonlyInstantiate(context, state, parameters[0], options) : IsEqual(action, "AddOptional") ? AddOptionalInstantiate(context, state, parameters[0], options) : IsEqual(action, "RemoveOptional") ? RemoveOptionalInstantiate(context, state, parameters[0], options) : IsEqual(action, "Capitalize") ? CapitalizeInstantiate(context, state, parameters[0], options) : IsEqual(action, "Conditional") ? ConditionalInstantiate(context, state, parameters[0], parameters[1], parameters[2], parameters[3], options) : IsEqual(action, "ConstructorParameters") ? ConstructorParametersInstantiate(context, state, parameters[0], options) : IsEqual(action, "Evaluate") ? EvaluateInstantiate(context, state, parameters[0], options) : IsEqual(action, "Exclude") ? ExcludeInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "Extract") ? ExtractInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "Index") ? IndexInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "InstanceType") ? InstanceTypeInstantiate(context, state, parameters[0], options) : IsEqual(action, "Interface") ? InterfaceInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "KeyOf") ? KeyOfInstantiate(context, state, parameters[0], options) : IsEqual(action, "Lowercase") ? LowercaseInstantiate(context, state, parameters[0], options) : IsEqual(action, "Mapped") ? MappedInstantiate(context, state, parameters[0], parameters[1], parameters[2], parameters[3], options) : IsEqual(action, "Module") ? ModuleInstantiate(context, state, parameters[0], options) : IsEqual(action, "NonNullable") ? NonNullableInstantiate(context, state, parameters[0], options) : IsEqual(action, "Pick") ? PickInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "Parameters") ? ParametersInstantiate(context, state, parameters[0], options) : IsEqual(action, "Partial") ? PartialInstantiate(context, state, parameters[0], options) : IsEqual(action, "Omit") ? OmitInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "ReadonlyObject") ? ReadonlyObjectInstantiate(context, state, parameters[0], options) : IsEqual(action, "Record") ? RecordInstantiate(context, state, parameters[0], parameters[1], options) : IsEqual(action, "Required") ? RequiredInstantiate(context, state, parameters[0], options) : IsEqual(action, "ReturnType") ? ReturnTypeInstantiate(context, state, parameters[0], options) : IsEqual(action, "TemplateLiteral") ? TemplateLiteralInstantiate(context, state, parameters[0], options) : IsEqual(action, "Uncapitalize") ? UncapitalizeInstantiate(context, state, parameters[0], options) : IsEqual(action, "Uppercase") ? UppercaseInstantiate(context, state, parameters[0], options) : IsEqual(action, "With") ? WithInstantiate(context, state, parameters[0], parameters[1]) : Deferred(action, parameters, options);
}
function InstantiateImmediate(context, state, type) {
  const instantiatedType = IsRef(type) ? RefInstantiate(context, state, type, type.$ref) : IsArray2(type) ? _Array_(InstantiateType(context, state, type.items), ArrayOptions(type)) : IsCall(type) ? CallInstantiate(context, state, type.target, type.arguments) : IsConstructor2(type) ? Constructor(InstantiateTypes(context, state, type.parameters), InstantiateType(context, state, type.instanceType), ConstructorOptions(type)) : IsFunction2(type) ? _Function_(InstantiateTypes(context, state, type.parameters), InstantiateType(context, state, type.returnType), FunctionOptions(type)) : IsDependent(type) ? Dependent(InstantiateType(context, state, type.if), InstantiateType(context, state, type.then), InstantiateType(context, state, type.else), DependentOptions(type)) : IsIntersect(type) ? Intersect(InstantiateTypes(context, state, type.allOf), IntersectOptions(type)) : IsObject2(type) ? _Object_(InstantiateProperties(context, state, type.properties), ObjectOptions(type)) : IsRecord(type) ? RecordFromPattern(RecordPattern(type), InstantiateType(context, state, RecordValue(type))) : IsRest(type) ? Rest(InstantiateType(context, state, type.items)) : IsTuple(type) ? Tuple(InstantiateElements(context, state, type.items), TupleOptions(type)) : IsUnion(type) ? Union(InstantiateTypes(context, state, type.anyOf), UnionOptions(type)) : type;
  const withModifiers = WithModifiers(type, instantiatedType);
  return withModifiers;
}
function InstantiateType(context, state, type) {
  const result = IsDeferred(type) ? InstantiateDeferred(context, state, type.action, type.parameters, type.options) : InstantiateImmediate(context, state, type);
  return result;
}
function Instantiate(context, type) {
  return InstantiateType(context, State([], []), type);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/immutable/instantiate_add.mjs
function AddImmutableAction(type, options) {
  const result = Update(type, { "~immutable": true }, options);
  return result;
}
function AddImmutableInstantiate(context, state, type, options) {
  const instantiatedType = InstantiateType(context, state, type);
  return AddImmutableAction(instantiatedType, options);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/_add_immutable.mjs
function AddImmutable(type, options = {}) {
  return AddImmutableAction(type, options);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/action/evaluate.mjs
function Evaluate(type, options = {}) {
  return EvaluateAction(type, options);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/type/engine/priority/priority.mjs
function Comparer(left, right) {
  const compareResult = Compare(left, right);
  return IsEqual(compareResult, CompareResultRightInside) ? 1 : IsEqual(compareResult, CompareResultDisjoint) ? 1 : 0;
}
function Insert(type, types, result = []) {
  return ShiftLeft(types, (left, right) => IsEqual(Comparer(type, left), 1) ? Insert(type, right, [...result, left]) : [...result, type, ...types], () => [...result, type]);
}
function Sort(types, result = []) {
  return ShiftLeft(types, (left, right) => Sort(right, Insert(left, result)), () => result);
}
function Priority(types) {
  const result = Sort(types);
  return result;
}
// packages/core/src/schema/version.ts
var SCHEMA_VERSION = "0.9.0";
var SEMVER_PATTERN = "^(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})$";
var semver = new RegExp(SEMVER_PATTERN);
function parts(version) {
  const match = semver.exec(version);
  if (match === null)
    return;
  return [Number(match[1]), Number(match[2])];
}
function checkVersion(found, ours = SCHEMA_VERSION) {
  const mine = parts(ours);
  if (mine === undefined)
    throw new Error(`The build's own schema version is invalid: ${ours}`);
  if (typeof found !== "string")
    return { kind: "invalid" };
  const theirs = parts(found);
  if (theirs === undefined)
    return { kind: "invalid" };
  const [major, minor] = theirs;
  const [myMajor, myMinor] = mine;
  if (major !== myMajor)
    return major > myMajor ? { kind: "newer", found } : { kind: "older", found };
  if (major === 0) {
    if (minor === myMinor)
      return { kind: "current" };
    return minor > myMinor ? { kind: "newer", found } : { kind: "older", found };
  }
  return minor > myMinor ? { kind: "newer", found } : { kind: "current" };
}
function versionIssue(file) {
  const found = typeof file === "object" && file !== null && !Array.isArray(file) ? Reflect.get(file, "schemaVersion") : undefined;
  const version = checkVersion(found);
  switch (version.kind) {
    case "current":
      return;
    case "invalid":
      return { path: "/schemaVersion", message: `is missing or not a version such as ${SCHEMA_VERSION}` };
    default:
      return {
        path: "/schemaVersion",
        message: `is ${version.kind} than this version of Tallied reads (${SCHEMA_VERSION})`
      };
  }
}

// packages/core/src/schema/fields.ts
var HIDDEN = "\\x00-\\x1f\\x7f-\\x9f\\u00ad\\u061c\\u180e\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u2069\\ufeff\\u{e0000}-\\u{e007f}";
function PlainText(max, description) {
  return String2({ pattern: `^(?=.*\\S)[^${HIDDEN}]{1,${max}}$`, description });
}
var SchemaVersion = String2({
  pattern: SEMVER_PATTERN,
  description: "The schema version this file was written for, as major.minor.patch."
});
var SourceLabel = String2({
  pattern: "^s[1-9][0-9]?$",
  description: "A neutral source label (s1, s2, ...). It never encodes who owns the source."
});
var SourceSecret = String2({
  pattern: "^TALLIED_SOURCE_[1-9][0-9]?$",
  description: "The name of the secret holding this source's read-only token, in the tallied-sources environment. Never a value."
});
var RepoNodeId = String2({
  pattern: "^(R_[A-Za-z0-9_-]{4,64}|MDEwOlJlcG9zaXRvcnk[A-Za-z0-9+/]{1,64}={0,2})$",
  description: "A GitHub repository node ID. Private repos are referred to only this way."
});
var ownerLogin = "[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}";
var GITHUB_LOGIN = new RegExp(`^${ownerLogin}$`);
var OwnerLogin = String2({
  pattern: `^${ownerLogin}$`,
  description: "A GitHub account or organization login the user chose to show by name."
});
var PublicRepoName = String2({
  pattern: `^${ownerLogin}/(?!\\.\\.?$)[A-Za-z0-9._-]{1,100}$`,
  description: "A repository as owner/name."
});
var LanguageName = PlainText(100, "A language name from GitHub Linguist's list, or Other; escaped wherever it's shown.");
var GroupLabel = PlainText(40, "A group's label. It is published, so it shouldn't name a client or employer.");
var ANONYMOUS_LABEL_PREFIX = "Private project";
var MAX_ANONYMOUS_NUMBER = 999;
var ANONYMOUS_LABEL_PATTERN = `^${ANONYMOUS_LABEL_PREFIX} ([1-9][0-9]{0,${String(MAX_ANONYMOUS_NUMBER).length - 1}})$`;
function anonymousLabel(n) {
  return `${ANONYMOUS_LABEL_PREFIX} ${n}`;
}
function anonymousLabelNumber(label) {
  const match = new RegExp(ANONYMOUS_LABEL_PATTERN).exec(label);
  const n = match?.[1] === undefined ? undefined : Number(match[1]);
  return n !== undefined && n <= MAX_ANONYMOUS_NUMBER ? n : undefined;
}
var AnonymousNumber = Integer({
  minimum: 1,
  maximum: MAX_ANONYMOUS_NUMBER,
  description: 'The N in "Private project N", unique within the config, so the label stays on its repo.'
});
var ANONYMOUS_SHOW_LEVELS = ["counts", "lines", "everything"];
var SHOW_LEVEL_FIELDS = {
  counts: { lines: false, languages: false },
  lines: { lines: true, languages: false },
  everything: { lines: true, languages: true }
};
var AnonymousShow = Enum(ANONYMOUS_SHOW_LEVELS, {
  description: "What an anonymous row's own figures show: counts (daily commits, PRs, reviews and issues, commits by hour and Conventional Commit type, sessions, and PRs closed, merge times, review outcomes, review comments and review response times, and releases), lines (plus lines added and removed, imported lines included, lines in test files, and commits and PRs by size), or everything (plus its languages by name, which can identify a project). The repo counts in full in every total either way."
});
var TimeZone = String2({
  pattern: "^[A-Za-z][A-Za-z0-9_+/-]{0,63}$",
  description: "An IANA time zone, such as Europe/Berlin or UTC."
});
var ISO_DATE_PATTERN = "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$";
var IsoDate = String2({ pattern: ISO_DATE_PATTERN });
var IsoDateTime = String2({
  pattern: "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\\.[0-9]{1,3})?Z$"
});
var COUNT_BOUNDS = { minimum: 0, maximum: 1e9 };
var Count = Integer(COUNT_BOUNDS);
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/pointer/pointer.mjs
function EncodeFragment(fragment) {
  return fragment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function DecodeFragment(fragment) {
  return fragment.replace(/~1/g, "/").replace(/~0/g, "~");
}
function Fragments(pointer) {
  const fragments = pointer.split("/").map(DecodeFragment);
  return fragments[0] === "" ? fragments.slice(1) : fragments;
}
function Get3(value, pointer) {
  let current = value;
  for (const fragment of Fragments(pointer)) {
    if (!IsObject(current) || IsUnsafePropertyKey(fragment))
      return;
    current = current[fragment];
  }
  return current;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/_refine.mjs
function IsRefine2(value) {
  return HasPropertyKey(value, "~refine") && IsArray(value["~refine"]) && Every(value["~refine"], 0, (value) => IsObject(value) && HasPropertyKey(value, "check") && HasPropertyKey(value, "error") && IsFunction(value.check) && IsFunction(value.error));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/schema.mjs
function IsSchemaObject(value) {
  return IsObject(value) && !IsArray(value);
}
function IsSchemaBoolean(value) {
  return IsBoolean(value);
}
function IsSchema2(value) {
  return IsSchemaObject(value) || IsSchemaBoolean(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/additionalItems.mjs
function IsAdditionalItems(schema) {
  return HasPropertyKey(schema, "additionalItems") && IsSchema2(schema.additionalItems);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/additionalProperties.mjs
function IsAdditionalProperties(schema) {
  return HasPropertyKey(schema, "additionalProperties") && IsSchema2(schema.additionalProperties);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/allOf.mjs
function IsAllOf(schema) {
  return HasPropertyKey(schema, "allOf") && IsArray(schema.allOf) && schema.allOf.every((value) => IsSchema2(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/anchor.mjs
function IsAnchor(schema) {
  return HasPropertyKey(schema, "$anchor") && IsString(schema.$anchor);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/anyOf.mjs
function IsAnyOf(schema) {
  return HasPropertyKey(schema, "anyOf") && IsArray(schema.anyOf) && schema.anyOf.every((value) => IsSchema2(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/const.mjs
function IsConst(value) {
  return HasPropertyKey(value, "const");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/contains.mjs
function IsContains(schema) {
  return HasPropertyKey(schema, "contains") && IsSchema2(schema.contains);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/default.mjs
function IsDefault(schema) {
  return HasPropertyKey(schema, "default");
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/dependencies.mjs
function IsDependencies(schema) {
  return HasPropertyKey(schema, "dependencies") && IsObject(schema.dependencies) && Object.values(schema.dependencies).every((value) => IsSchema2(value) || IsArray(value) && value.every((value) => IsString(value)));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/dependentRequired.mjs
function IsDependentRequired(schema) {
  return HasPropertyKey(schema, "dependentRequired") && IsObject(schema.dependentRequired) && Object.values(schema.dependentRequired).every((value) => IsArray(value) && value.every((value) => IsString(value)));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/dependentSchemas.mjs
function IsDependentSchemas(schema) {
  return HasPropertyKey(schema, "dependentSchemas") && IsObject(schema.dependentSchemas) && Object.values(schema.dependentSchemas).every((value) => IsSchema2(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/dynamicAnchor.mjs
function IsDynamicAnchor(schema) {
  return HasPropertyKey(schema, "$dynamicAnchor") && IsString(schema.$dynamicAnchor);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/dynamicRef.mjs
function IsDynamicRef(schema) {
  return HasPropertyKey(schema, "$dynamicRef") && IsString(schema.$dynamicRef);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/else.mjs
function IsElse(schema) {
  return HasPropertyKey(schema, "else") && IsSchema2(schema.else);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/enum.mjs
function IsEnum2(schema) {
  return HasPropertyKey(schema, "enum") && IsArray(schema.enum);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/exclusiveMaximum.mjs
function IsExclusiveMaximum(schema) {
  return HasPropertyKey(schema, "exclusiveMaximum") && (IsNumber(schema.exclusiveMaximum) || IsBigInt(schema.exclusiveMaximum));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/exclusiveMinimum.mjs
function IsExclusiveMinimum(schema) {
  return HasPropertyKey(schema, "exclusiveMinimum") && (IsNumber(schema.exclusiveMinimum) || IsBigInt(schema.exclusiveMinimum));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/format.mjs
function IsFormat(schema) {
  return HasPropertyKey(schema, "format") && IsString(schema.format);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/id.mjs
function IsId(schema) {
  return HasPropertyKey(schema, "$id") && IsString(schema.$id);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/if.mjs
function IsIf(schema) {
  return HasPropertyKey(schema, "if") && IsSchema2(schema.if);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/items.mjs
function IsItems(schema) {
  return HasPropertyKey(schema, "items") && (IsSchema2(schema.items) || IsArray(schema.items) && schema.items.every((value) => {
    return IsSchema2(value);
  }));
}
function IsItemsSized(schema) {
  return IsItems(schema) && IsArray(schema.items);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/maximum.mjs
function IsMaximum(schema) {
  return HasPropertyKey(schema, "maximum") && (IsNumber(schema.maximum) || IsBigInt(schema.maximum));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/maxContains.mjs
function IsMaxContains(schema) {
  return HasPropertyKey(schema, "maxContains") && IsNumber(schema.maxContains);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/maxItems.mjs
function IsMaxItems(schema) {
  return HasPropertyKey(schema, "maxItems") && IsNumber(schema.maxItems);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/maxLength.mjs
function IsMaxLength3(schema) {
  return HasPropertyKey(schema, "maxLength") && IsNumber(schema.maxLength);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/maxProperties.mjs
function IsMaxProperties(schema) {
  return HasPropertyKey(schema, "maxProperties") && IsNumber(schema.maxProperties);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/minimum.mjs
function IsMinimum(schema) {
  return HasPropertyKey(schema, "minimum") && (IsNumber(schema.minimum) || IsBigInt(schema.minimum));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/minContains.mjs
function IsMinContains(schema) {
  return HasPropertyKey(schema, "minContains") && IsNumber(schema.minContains);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/minItems.mjs
function IsMinItems(schema) {
  return HasPropertyKey(schema, "minItems") && IsNumber(schema.minItems);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/minLength.mjs
function IsMinLength3(schema) {
  return HasPropertyKey(schema, "minLength") && IsNumber(schema.minLength);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/minProperties.mjs
function IsMinProperties(schema) {
  return HasPropertyKey(schema, "minProperties") && IsNumber(schema.minProperties);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/multipleOf.mjs
function IsMultipleOf2(schema) {
  return HasPropertyKey(schema, "multipleOf") && (IsNumber(schema.multipleOf) || IsBigInt(schema.multipleOf));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/not.mjs
function IsNot(schema) {
  return HasPropertyKey(schema, "not") && IsSchema2(schema.not);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/oneOf.mjs
function IsOneOf(schema) {
  return HasPropertyKey(schema, "oneOf") && IsArray(schema.oneOf) && schema.oneOf.every((value) => IsSchema2(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/pattern.mjs
function IsPattern(schema) {
  return HasPropertyKey(schema, "pattern") && (IsString(schema.pattern) || schema.pattern instanceof RegExp);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/patternProperties.mjs
function IsPatternProperties(schema) {
  return HasPropertyKey(schema, "patternProperties") && IsObject(schema.patternProperties) && Object.values(schema.patternProperties).every((value) => IsSchema2(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/prefixItems.mjs
function IsPrefixItems(schema) {
  return HasPropertyKey(schema, "prefixItems") && IsArray(schema.prefixItems) && schema.prefixItems.every((schema) => IsSchema2(schema));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/properties.mjs
function IsProperties(schema) {
  return HasPropertyKey(schema, "properties") && IsObject(schema.properties) && Object.values(schema.properties).every((value) => IsSchema2(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/propertyNames.mjs
function IsPropertyNames(schema) {
  return HasPropertyKey(schema, "propertyNames") && (IsObject(schema.propertyNames) || IsSchema2(schema.propertyNames));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/recursiveAnchor.mjs
function IsRecursiveAnchor(schema) {
  return HasPropertyKey(schema, "$recursiveAnchor") && IsBoolean(schema.$recursiveAnchor);
}
function IsRecursiveAnchorTrue(schema) {
  return IsRecursiveAnchor(schema) && IsEqual(schema.$recursiveAnchor, true);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/recursiveRef.mjs
function IsRecursiveRef(schema) {
  return HasPropertyKey(schema, "$recursiveRef") && IsString(schema.$recursiveRef);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/ref.mjs
function IsRef2(schema) {
  return HasPropertyKey(schema, "$ref") && IsString(schema.$ref);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/required.mjs
function IsRequired(schema) {
  return HasPropertyKey(schema, "required") && IsArray(schema.required) && schema.required.every((value) => IsString(value));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/then.mjs
function IsThen(schema) {
  return HasPropertyKey(schema, "then") && IsSchema2(schema.then);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/type.mjs
function IsType(schema) {
  return HasPropertyKey(schema, "type") && (IsString(schema.type) || IsArray(schema.type) && schema.type.every((value) => IsString(value)));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/uniqueItems.mjs
function IsUniqueItems(schema) {
  return HasPropertyKey(schema, "uniqueItems") && IsBoolean(schema.uniqueItems);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/unevaluatedItems.mjs
function IsUnevaluatedItems(schema) {
  return HasPropertyKey(schema, "unevaluatedItems") && IsSchema2(schema.unevaluatedItems);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/types/unevaluatedProperties.mjs
function IsUnevaluatedProperties(schema) {
  return HasPropertyKey(schema, "unevaluatedProperties") && IsSchema2(schema.unevaluatedProperties);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/_stack.mjs
var DefaultUri = "urn:typebox:root";
function NextUri(ref, base) {
  return URL.canParse(ref, base) ? new URL(ref, base) : IsEqual(base, DefaultUri) ? new URL(`${base}:${ref}`) : new URL(`${base.slice(0, base.lastIndexOf(":"))}:${ref}`);
}
function Stack(context, schema) {
  const base = IsSchemaObject(schema) && IsId(schema) ? NextUri(schema.$id, DefaultUri).href : DefaultUri;
  return {
    context,
    schema,
    lexicalSchema: schema,
    lexicalBase: base,
    resourceBase: base,
    referenceBase: base,
    ids: [],
    useResourceBaseForReference: true,
    recursiveAnchor: undefined,
    dynamicAnchors: [],
    resourceEntries: new Map,
    pendingResource: true,
    enteredResource: false
  };
}
function RegisterResourceAnchors(anchors, schema, isRoot = true) {
  if (IsSchemaBoolean(schema))
    return anchors;
  if (Array.isArray(schema))
    return schema.reduce((result, item) => RegisterResourceAnchors(result, item, false), anchors);
  if (!IsSchemaObject(schema))
    return anchors;
  if (!isRoot && IsId(schema))
    return anchors;
  const next = !isRoot && IsDynamicAnchor(schema) ? [...anchors, schema] : anchors;
  return Object.keys(schema).reduce((result, key) => RegisterResourceAnchors(result, schema[key], false), next);
}
function ResourceEntry(stack, schema) {
  return stack.resourceEntries.get(schema);
}
function NextEnteredResource(stack, schema) {
  return stack.enteredResource || ResourceEntry(stack, schema) !== undefined;
}
function IsRelativeId(schema) {
  return !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(schema.$id);
}
function NextIds(stack, schema) {
  return IsId(schema) ? [...stack.ids, schema] : stack.ids;
}
function NextRecursiveAnchor(stack, schema) {
  return stack.recursiveAnchor ?? (IsRecursiveAnchorTrue(schema) ? schema : undefined);
}
function NextDynamicAnchors(stack, schema) {
  const registered = IsId(schema) ? RegisterResourceAnchors(stack.dynamicAnchors, schema) : stack.dynamicAnchors;
  return IsDynamicAnchor(schema) ? [...registered, schema] : registered;
}
function NextPendingResource(stack, schema) {
  return IsId(schema) ? false : stack.pendingResource;
}
function NextLexicalBase(stack, schema) {
  const entry = ResourceEntry(stack, schema);
  if (entry)
    return entry.base;
  return IsId(schema) ? NextUri(schema.$id, stack.lexicalBase).href : stack.lexicalBase;
}
function NextResourceBase(stack, schema) {
  const entry = ResourceEntry(stack, schema);
  if (entry)
    return entry.base;
  return IsId(schema) && stack.pendingResource ? NextUri(schema.$id, stack.resourceBase).href : stack.resourceBase;
}
function NextUseResourceBaseForReference(stack, schema) {
  return IsId(schema) ? !IsRelativeId(schema) : stack.useResourceBaseForReference;
}
function NextReferenceBase(stack, schema) {
  const isRetrieved = NextEnteredResource(stack, schema);
  const useResourceBaseForReference = NextUseResourceBaseForReference(stack, schema);
  return isRetrieved || useResourceBaseForReference ? NextResourceBase(stack, schema) : NextLexicalBase(stack, schema);
}
function NextLexicalSchema(stack, schema) {
  const entry = ResourceEntry(stack, schema);
  if (entry)
    return entry.root;
  return IsId(schema) ? schema : stack.lexicalSchema;
}
function HasStackKeywords(stack, schema) {
  return IsSchemaObject(schema) && (IsId(schema) || IsDynamicAnchor(schema) || IsUndefined(stack.recursiveAnchor) && IsRecursiveAnchorTrue(schema) || !IsUndefined(ResourceEntry(stack, schema)));
}
function NextStack(stack, schema) {
  return HasStackKeywords(stack, schema) ? {
    ...stack,
    ids: NextIds(stack, schema),
    dynamicAnchors: NextDynamicAnchors(stack, schema),
    recursiveAnchor: NextRecursiveAnchor(stack, schema),
    pendingResource: NextPendingResource(stack, schema),
    lexicalBase: NextLexicalBase(stack, schema),
    resourceBase: NextResourceBase(stack, schema),
    useResourceBaseForReference: NextUseResourceBaseForReference(stack, schema),
    referenceBase: NextReferenceBase(stack, schema),
    lexicalSchema: NextLexicalSchema(stack, schema),
    enteredResource: NextEnteredResource(stack, schema)
  } : stack;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/resolve/resolve.mjs
function RelativeBase(schema, base) {
  return IsSchemaObject(schema) && IsId(schema) ? NextUri(schema.$id, base.href) : base;
}
function AbsoluteBase(base) {
  return NextUri(base, DefaultUri);
}
function CanonicalHref(url) {
  return url.href.split("#")[0];
}
function Base(schema, base, target) {
  return SearchBase(schema, AbsoluteBase(base), target);
}
function RefRoot(stack, ref) {
  return ref.$ref.startsWith("#") || stack.enteredResource ? stack.lexicalSchema : stack.schema;
}
function SearchDynamicAnchor(schema, name) {
  if (IsObject(schema) && IsDynamicAnchor(schema) && IsEqual(schema.$dynamicAnchor, name)) {
    return schema;
  }
  if (IsObject(schema)) {
    for (const key of Keys(schema)) {
      const result = SearchDynamicAnchor(schema[key], name);
      if (result)
        return result;
    }
  }
  return;
}
function SearchBase(schema, base, target) {
  if (IsEqual(schema, target))
    return base.href;
  const nextBase = RelativeBase(schema, base);
  if (IsArray(schema)) {
    for (const item of schema) {
      const result = SearchBase(item, nextBase, target);
      if (!IsUndefined(result))
        return result;
    }
  } else if (IsObject(schema)) {
    for (const key of Keys(schema)) {
      const result = SearchBase(schema[key], nextBase, target);
      if (!IsUndefined(result))
        return result;
    }
  }
  return;
}
function MatchWithHash(schema, ref) {
  if (ref.href.endsWith("#"))
    return schema;
  if (!ref.hash.startsWith("#"))
    return;
  const fragment = decodeURIComponent(ref.hash.slice(1));
  if (!fragment.startsWith("/"))
    return;
  return Get3(schema, fragment);
}
function MatchWithId(schema, base, ref) {
  if (!IsId(schema))
    return;
  if (IsEqual(schema.$id, ref.hash))
    return schema;
  const absoluteRef = new URL(ref.href, base.href);
  if (IsEqual(base.pathname, absoluteRef.pathname))
    return ref.hash.startsWith("#") ? MatchWithHash(schema, ref) : schema;
  return;
}
function MatchWithAnchor(schema, base, ref) {
  if (!IsAnchor(schema))
    return;
  const absoluteAnchor = new URL(`#${schema.$anchor}`, base.href);
  const absoluteRef = new URL(ref.href, base.href);
  return IsEqual(absoluteAnchor.href, absoluteRef.href) ? schema : undefined;
}
function MatchWithDynamicAnchor(schema, base, ref) {
  if (!IsDynamicAnchor(schema))
    return;
  const absoluteAnchor = new URL(`#${schema.$dynamicAnchor}`, base.href);
  const absoluteRef = new URL(ref.href, base.href);
  const isMatch = IsEqual(absoluteAnchor.href, absoluteRef.href);
  return isMatch ? schema : undefined;
}
function MatchSchemaObject(schema, base, ref) {
  if (!IsSchemaObject(schema))
    return;
  return MatchWithId(schema, base, ref) ?? MatchWithAnchor(schema, base, ref) ?? MatchWithDynamicAnchor(schema, base, ref) ?? MatchWithHash(schema, ref);
}
function MatchFromArray(schema, base, ref) {
  if (!IsArray(schema))
    return;
  return schema.reduce((result, item) => {
    const match = Match4(item, base, ref);
    return !IsUndefined(match) ? match : result;
  }, undefined);
}
function MatchFromObject(schema, base, ref) {
  if (!IsObject(schema))
    return;
  return Keys(schema).reduce((result, key) => {
    if (IsEqual(key, "const") || IsEqual(key, "enum"))
      return result;
    const match = Match4(schema[key], base, ref);
    return !IsUndefined(match) ? match : result;
  }, undefined);
}
function Match4(schema, base, ref) {
  const relativeBase = RelativeBase(schema, base);
  return MatchSchemaObject(schema, relativeBase, ref) ?? MatchFromArray(schema, relativeBase, ref) ?? MatchFromObject(schema, relativeBase, ref);
}
function Resource(context, schema, base, ref) {
  const result = RefInternal(context, schema, base, ref);
  return IsSchemaObject(result) && IsId(result) ? result : undefined;
}
function FindDeferredResourceLegacy(stack, ref, schema) {
  if (!ref.$ref.startsWith("#"))
    return;
  if (!IsSchemaObject(stack.schema) || HasPropertyKey(stack.schema, "$schema"))
    return;
  const targetBase = Base(stack.lexicalSchema, stack.referenceBase, schema);
  if (IsUndefined(targetBase) || IsEqual(targetBase, stack.referenceBase))
    return;
  return { target: schema, base: targetBase, root: stack.lexicalSchema };
}
function FindDeferredResourceModern(stack, canonical, schema) {
  const remoteRoot = stack.context[canonical];
  if (!IsSchemaObject(remoteRoot))
    return;
  const base = RelativeBase(remoteRoot, new URL(canonical)).href;
  return { target: schema, base, root: remoteRoot };
}
function FindDeferredResource(stack, ref, schema, canonical, isRemote) {
  const remote = isRemote ? FindDeferredResourceModern(stack, canonical, schema) : undefined;
  return IsUndefined(remote) ? FindDeferredResourceLegacy(stack, ref, schema) : remote;
}
function FindResolvedResource(stack, canonical, schema) {
  if (IsId(schema))
    return;
  const resource = Resource(stack.context, stack.schema, stack.referenceBase, canonical);
  if (!resource || stack.ids.includes(resource))
    return;
  return { resource };
}
function RefInternalWithContext(context, ref) {
  return HasPropertyKey(context, ref) ? context[ref] : undefined;
}
function RefInternalWithLocal(schema, base, ref) {
  return Match4(schema, base, ref);
}
function RefInternalWithRemote(context, base, ref) {
  const canonicalHref = CanonicalHref(ref);
  if (!HasPropertyKey(context, canonicalHref) || IsEqual(canonicalHref, CanonicalHref(base)))
    return;
  const remoteSchema = context[canonicalHref];
  const remoteBase = RelativeBase(remoteSchema, new URL(canonicalHref));
  return IsEqual(ref.hash, "") ? remoteSchema : Match4(remoteSchema, remoteBase, ref);
}
function RefInternal(context, schema, base, ref) {
  const absoluteBase = AbsoluteBase(base);
  const target = NextUri(ref, absoluteBase.href);
  return RefInternalWithContext(context, ref) ?? RefInternalWithLocal(schema, absoluteBase, target) ?? RefInternalWithRemote(context, absoluteBase, target);
}
function RefNextStackDeferred(stack, deferredResource) {
  if (!deferredResource)
    return stack;
  const resourceEntries = new Map(stack.resourceEntries);
  resourceEntries.set(deferredResource.target, { base: deferredResource.base, root: deferredResource.root });
  return { ...stack, resourceEntries };
}
function RefNextStackResolved(stack, resolvedResource) {
  return resolvedResource ? NextStack(stack, resolvedResource.resource) : stack;
}
function RefNextStack(stack, pendingResource, deferredResource, resolvedResource) {
  const withDeferred = RefNextStackDeferred({ ...stack, pendingResource }, deferredResource);
  const withResolved = RefNextStackResolved(withDeferred, resolvedResource);
  return withResolved;
}
function RefResultFound(stack, ref, schema) {
  const canonical = CanonicalHref(NextUri(ref.$ref, stack.referenceBase));
  const isRemote = !IsEqual(canonical, stack.resourceBase);
  const deferredResource = FindDeferredResource(stack, ref, schema, canonical, isRemote);
  const resolvedResource = isRemote ? FindResolvedResource(stack, canonical, schema) : undefined;
  return { schema, stack: RefNextStack(stack, true, deferredResource, resolvedResource) };
}
function RefResultNotFound(stack, schema) {
  return { schema, stack: RefNextStack(stack, !IsUndefined(schema)) };
}
function Ref2(stack, ref) {
  const schema = RefInternal(stack.context, RefRoot(stack, ref), stack.referenceBase, ref.$ref);
  return IsSchemaObject(schema) ? RefResultFound(stack, ref, schema) : RefResultNotFound(stack, schema);
}
function IsRecursiveAnchorInScope(stack) {
  return IsSchemaObject(stack.lexicalSchema) && IsRecursiveAnchorTrue(stack.lexicalSchema);
}
function RecursiveRef(stack, recursiveRef) {
  const schema = IsRecursiveAnchorInScope(stack) ? stack.recursiveAnchor : stack.lexicalSchema;
  return RefInternal(stack.context, schema, stack.lexicalBase, recursiveRef.$recursiveRef);
}
function DynamicRefName(stack, ref) {
  if (!ref.includes("#"))
    return ref;
  const uri = NextUri(ref, AbsoluteBase(stack.lexicalBase).href);
  return decodeURIComponent(uri.hash.slice(1));
}
function FindScopedDynamicAnchor(stack, name) {
  return stack.dynamicAnchors.find((anchor) => IsEqual(anchor.$dynamicAnchor, name)) ?? SearchDynamicAnchor(stack.lexicalSchema, name) ?? SearchDynamicAnchor(stack.schema, name);
}
function DynamicRefWhenFound(stack, name, fragmentTarget) {
  if (!IsSchemaObject(fragmentTarget) || !IsDynamicAnchor(fragmentTarget))
    return fragmentTarget;
  return name.startsWith("/") ? fragmentTarget : FindScopedDynamicAnchor(stack, fragmentTarget.$dynamicAnchor);
}
function DynamicRef(stack, dynamicRef) {
  const name = DynamicRefName(stack, dynamicRef.$dynamicRef);
  const fragmentRoot = dynamicRef.$dynamicRef.startsWith("#") ? stack.lexicalSchema : stack.schema;
  const fragmentTarget = RefInternal(stack.context, fragmentRoot, stack.lexicalBase, dynamicRef.$dynamicRef);
  return IsUndefined(fragmentTarget) ? FindScopedDynamicAnchor(stack, name) : DynamicRefWhenFound(stack, name, fragmentTarget);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/_context.mjs
class CheckContext {
  constructor() {
    const indices = new Set;
    const keys = new Set;
    this.stack = [{ indices, keys }];
  }
  Push() {
    const indices = new Set;
    const keys = new Set;
    this.stack.push({ indices, keys });
    return true;
  }
  Pop() {
    this.stack.pop();
    return true;
  }
  AddIndex(index) {
    this.GetIndices().add(index);
    return true;
  }
  AddKey(key) {
    this.GetKeys().add(key);
    return true;
  }
  GetIndices() {
    const top = this.stack[this.stack.length - 1];
    return top.indices;
  }
  GetKeys() {
    const top = this.stack[this.stack.length - 1];
    return top.keys;
  }
  Merge(results) {
    for (const context of results) {
      context.GetIndices().forEach((value) => this.GetIndices().add(value));
      context.GetKeys().forEach((value) => this.GetKeys().add(value));
    }
    return true;
  }
}

class ErrorContext extends CheckContext {
  constructor() {
    super();
    this.errors = [];
  }
  AtCapacity() {
    return this.errors.length >= Get().maxErrors;
  }
  AddError(keyword, schemaPath, instancePath, params) {
    return this.AddErrorObject({ keyword, schemaPath, instancePath, params });
  }
  AddErrors(error) {
    error.forEach((error) => this.AddErrorObject(error));
    return false;
  }
  GetErrors() {
    return this.errors;
  }
  AddErrorObject(error) {
    if (!this.AtCapacity())
      this.errors.push(error);
    return false;
  }
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/_refine.mjs
function CheckRefine(_stack, _context, schema, value) {
  return Every(schema["~refine"], 0, (refinement, _) => refinement.check(value));
}
function ErrorRefine(_stack, context, schemaPath, instancePath, schema, value) {
  return EveryAll(schema["~refine"], 0, (refinement, index) => {
    return refinement.check(value) || context.AddError("~refine", schemaPath, instancePath, { index, message: refinement.error(value) });
  });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/additionalItems.mjs
function IsValid(schema) {
  return IsItems(schema) && IsArray(schema.items);
}
function CheckAdditionalItems(stack, context, schema, value) {
  if (!IsValid(schema))
    return true;
  const isAdditionalItems = Every(value, 0, (item, index) => {
    return IsLessThan(index, schema.items.length) || CheckSchemaPushStack(stack, context, schema.additionalItems, item) && context.AddIndex(index);
  });
  return isAdditionalItems;
}
function ErrorAdditionalItems(stack, context, schemaPath, instancePath, schema, value) {
  if (!IsValid(schema))
    return true;
  const isAdditionalItems = Every(value, 0, (item, index) => {
    const nextSchemaPath = `${schemaPath}/additionalItems`;
    const nextInstancePath = `${instancePath}/${index}`;
    return IsLessThan(index, schema.items.length) || ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema.additionalItems, item) && context.AddIndex(index);
  });
  return isAdditionalItems;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/_regexp.mjs
function UnicodeRegExp(pattern) {
  return new RegExp(pattern, "u");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/additionalProperties.mjs
function GetPropertyKeyAsPattern(key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return `^${escaped}$`;
}
function GetPropertiesPattern(schema) {
  const patterns = [];
  if (IsPatternProperties(schema))
    patterns.push(...Keys(schema.patternProperties));
  if (IsProperties(schema))
    patterns.push(...Keys(schema.properties).map(GetPropertyKeyAsPattern));
  return IsEqual(patterns.length, 0) ? "(?!)" : `(${patterns.join("|")})`;
}
function CheckAdditionalProperties(stack, context, schema, value) {
  const regexp = UnicodeRegExp(GetPropertiesPattern(schema));
  const isAdditionalProperties = Every(Keys(value), 0, (key, _index) => {
    return regexp.test(key) || CheckSchemaPushStack(stack, context, schema.additionalProperties, value[key]) && context.AddKey(key);
  });
  return isAdditionalProperties;
}
function ErrorAdditionalProperties(stack, context, schemaPath, instancePath, schema, value) {
  const regexp = UnicodeRegExp(GetPropertiesPattern(schema));
  const additionalProperties = [];
  const isAdditionalProperties = EveryAll(Keys(value), 0, (key, _index) => {
    const nextSchemaPath = `${schemaPath}/additionalProperties`;
    const nextInstancePath = `${instancePath}/${EncodeFragment(key)}`;
    const isAdditionalProperty = regexp.test(key) || ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema.additionalProperties, value[key]) && context.AddKey(key);
    if (!isAdditionalProperty)
      additionalProperties.push(key);
    return isAdditionalProperty;
  });
  return isAdditionalProperties || context.AddError("additionalProperties", schemaPath, instancePath, { additionalProperties });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/allOf.mjs
function CheckAllOf(stack, context, schema, value) {
  const results = schema.allOf.reduce((result, schema) => {
    const nextContext = new CheckContext;
    return CheckSchema(stack, nextContext, schema, value) ? [...result, nextContext] : result;
  }, []);
  return IsEqual(results.length, schema.allOf.length) && context.Merge(results);
}
function ErrorAllOf(stack, context, schemaPath, instancePath, schema, value) {
  const failedContexts = [];
  const results = schema.allOf.reduce((result, schema, index) => {
    const nextSchemaPath = `${schemaPath}/allOf/${index}`;
    const nextContext = new ErrorContext;
    const isSchema = ErrorSchema(stack, nextContext, nextSchemaPath, instancePath, schema, value);
    if (!isSchema)
      failedContexts.push(nextContext);
    return isSchema ? [...result, nextContext] : result;
  }, []);
  const isAllOf = IsEqual(results.length, schema.allOf.length) && context.Merge(results);
  if (!isAllOf)
    failedContexts.forEach((failed) => context.AddErrors(failed.GetErrors()));
  return isAllOf;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/anyOf.mjs
function CheckAnyOf(stack, context, schema, value) {
  const results = schema.anyOf.reduce((result, schema) => {
    const nextContext = new CheckContext;
    return CheckSchema(stack, nextContext, schema, value) ? [...result, nextContext] : result;
  }, []);
  return IsGreaterThan(results.length, 0) && context.Merge(results);
}
function ErrorAnyOf(stack, context, schemaPath, instancePath, schema, value) {
  const failedContexts = [];
  const results = schema.anyOf.reduce((result, schema, index) => {
    const nextContext = new ErrorContext;
    const nextSchemaPath = `${schemaPath}/anyOf/${index}`;
    const isSchema = ErrorSchema(stack, nextContext, nextSchemaPath, instancePath, schema, value);
    if (!isSchema)
      failedContexts.push(nextContext);
    return isSchema ? [...result, nextContext] : result;
  }, []);
  const isAnyOf = IsGreaterThan(results.length, 0) && context.Merge(results);
  if (!isAnyOf)
    failedContexts.forEach((failed) => context.AddErrors(failed.GetErrors()));
  return isAnyOf || context.AddError("anyOf", schemaPath, instancePath, {});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/boolean.mjs
function CheckSchemaBoolean(_stack, _context, schema, _value) {
  return schema;
}
function ErrorSchemaBoolean(stack, context, schemaPath, instancePath, schema, value) {
  return CheckSchemaBoolean(stack, context, schema, value) || context.AddError("boolean", schemaPath, instancePath, {});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/const.mjs
function CheckConst(_stack, _context, schema, value) {
  return IsValueLike(schema.const) ? IsEqual(value, schema.const) : IsDeepEqual(value, schema.const);
}
function ErrorConst(stack, context, schemaPath, instancePath, schema, value) {
  return CheckConst(stack, context, schema, value) || context.AddError("const", schemaPath, instancePath, { allowedValue: schema.const });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/contains.mjs
function IsValid2(schema) {
  return !(IsMinContains(schema) && IsEqual(schema.minContains, 0));
}
function CheckContains(stack, context, schema, value) {
  if (!IsValid2(schema))
    return true;
  return !IsEqual(value.length, 0) && SomeAll(value, (item, index) => {
    return CheckSchema(stack, context, schema.contains, item) && context.AddIndex(index);
  });
}
function ErrorContains(stack, context, schemaPath, instancePath, schema, value) {
  return CheckContains(stack, context, schema, value) || context.AddError("contains", schemaPath, instancePath, { minContains: 1 });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/dependencies.mjs
function CheckDependencies(stack, context, schema, value) {
  const isLength = IsEqual(Keys(value).length, 0);
  const isEvery = Every(Entries(schema.dependencies), 0, ([key, schema]) => {
    return !HasPropertyKey(value, key) || (IsArray(schema) ? schema.every((key) => HasPropertyKey(value, key)) : CheckSchema(stack, context, schema, value));
  });
  return isLength || isEvery;
}
function ErrorDependencies(stack, context, schemaPath, instancePath, schema, value) {
  const isLength = IsEqual(Keys(value).length, 0);
  const isEvery = EveryAll(Entries(schema.dependencies), 0, ([key, schema]) => {
    const nextSchemaPath = `${schemaPath}/dependencies/${EncodeFragment(key)}`;
    return !HasPropertyKey(value, key) || (IsArray(schema) ? schema.every((dependency) => HasPropertyKey(value, dependency) || context.AddError("dependencies", schemaPath, instancePath, { property: key, dependencies: schema })) : ErrorSchema(stack, context, nextSchemaPath, instancePath, schema, value));
  });
  return isLength || isEvery;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/dependentRequired.mjs
function CheckDependentRequired(_stack, _context, schema, value) {
  const isLength = IsEqual(Keys(value).length, 0);
  const isEvery = Every(Entries(schema.dependentRequired), 0, ([key, keys]) => {
    return !HasPropertyKey(value, key) || keys.every((key) => HasPropertyKey(value, key));
  });
  return isLength || isEvery;
}
function ErrorDependentRequired(_stack, context, schemaPath, instancePath, schema, value) {
  const isLength = IsEqual(Keys(value).length, 0);
  const isEveryEntry = EveryAll(Entries(schema.dependentRequired), 0, ([key, keys]) => {
    return !HasPropertyKey(value, key) || EveryAll(keys, 0, (dependency) => HasPropertyKey(value, dependency) || context.AddError("dependentRequired", schemaPath, instancePath, { property: key, dependencies: keys }));
  });
  return isLength || isEveryEntry;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/dependentSchemas.mjs
function CheckDependentSchemas(stack, context, schema, value) {
  const isLength = IsEqual(Keys(value).length, 0);
  const isEvery = Every(Entries(schema.dependentSchemas), 0, ([key, schema]) => {
    return !HasPropertyKey(value, key) || CheckSchema(stack, context, schema, value);
  });
  return isLength || isEvery;
}
function ErrorDependentSchemas(stack, context, schemaPath, instancePath, schema, value) {
  const isLength = IsEqual(Keys(value).length, 0);
  const isEvery = EveryAll(Entries(schema.dependentSchemas), 0, ([key, schema]) => {
    const nextSchemaPath = `${schemaPath}/dependentSchemas/${EncodeFragment(key)}`;
    return !HasPropertyKey(value, key) || ErrorSchema(stack, context, nextSchemaPath, instancePath, schema, value);
  });
  return isLength || isEvery;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/dynamicRef.mjs
function CheckDynamicRef(stack, context, schema, value) {
  const target = DynamicRef(stack, schema) ?? false;
  const nextStack = target ? { ...stack, pendingResource: true } : stack;
  return IsSchema2(target) && CheckSchema(nextStack, context, target, value);
}
function ErrorDynamicRef(stack, context, schemaPath, instancePath, schema, value) {
  const target = DynamicRef(stack, schema) ?? false;
  const nextStack = target ? { ...stack, pendingResource: true } : stack;
  return IsSchema2(target) && ErrorSchema(nextStack, context, schemaPath, instancePath, target, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/enum.mjs
function CheckEnum(_stack, _context, schema, value) {
  return Some(schema.enum, (option) => IsValueLike(option) ? IsEqual(value, option) : IsDeepEqual(value, option));
}
function ErrorEnum(stack, context, schemaPath, instancePath, schema, value) {
  return CheckEnum(stack, context, schema, value) || context.AddError("enum", schemaPath, instancePath, { allowedValues: schema.enum });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/exclusiveMaximum.mjs
function CheckExclusiveMaximum(_stack, _context, schema, value) {
  return IsLessThan(value, schema.exclusiveMaximum);
}
function ErrorExclusiveMaximum(stack, context, schemaPath, instancePath, schema, value) {
  return CheckExclusiveMaximum(stack, context, schema, value) || context.AddError("exclusiveMaximum", schemaPath, instancePath, { comparison: "<", limit: schema.exclusiveMaximum });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/exclusiveMinimum.mjs
function CheckExclusiveMinimum(_stack, _context, schema, value) {
  return IsGreaterThan(value, schema.exclusiveMinimum);
}
function ErrorExclusiveMinimum(stack, context, schemaPath, instancePath, schema, value) {
  return CheckExclusiveMinimum(stack, context, schema, value) || context.AddError("exclusiveMinimum", schemaPath, instancePath, { comparison: ">", limit: schema.exclusiveMinimum });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/date.mjs
var DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
var DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
function IsLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}
function IsDate2(value) {
  const matches = DATE.exec(value);
  if (!matches)
    return false;
  const year = +matches[1];
  const month = +matches[2];
  const day = +matches[3];
  return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && IsLeapYear(year) ? 29 : DAYS[month]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/time.mjs
var TIME = /^(\d\d):(\d\d):(\d\d)(?:\.\d+)?(?:([Zz])|([+-])(\d\d):(\d\d))?$/;
function IsTime(value, strictTimeZone = true) {
  const matches = TIME.exec(value);
  if (!matches)
    return false;
  if (strictTimeZone && !matches[4] && !matches[5])
    return false;
  const hr = +matches[1];
  const min = +matches[2];
  const sec = +matches[3];
  if (hr > 23 || min > 59 || sec > 60)
    return false;
  if (matches[5]) {
    const tzH = +matches[6];
    const tzM = +matches[7];
    if (tzH > 23 || tzM > 59)
      return false;
  }
  if (sec < 60)
    return true;
  const tzSign = matches[5] === "-" ? -1 : 1;
  const tzH = +(matches[6] || 0);
  const tzM = +(matches[7] || 0);
  const totalUtcMin = hr * 60 + min - tzSign * (tzH * 60 + tzM);
  return (totalUtcMin % 1440 + 1440) % 1440 === 1439;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/date_time.mjs
var DATE_TIME_SUFFIX = /^(?:\[!?(?:(?!\.{1,2}[/\]])[A-Za-z._][A-Za-z._0-9+-]{0,13}(?:\/(?!\.{1,2}[/\]])[A-Za-z._][A-Za-z._0-9+-]{0,13})*|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])\](?:\[!?[a-z_][a-z_0-9-]*=[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\])*|(?:\[!?[a-z_][a-z_0-9-]*=[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\])*)$/;
function IsDateTime(value) {
  const index = value.indexOf("[");
  const datetime = index === -1 ? value : value.slice(0, index);
  if (index !== -1 && !DATE_TIME_SUFFIX.test(value.slice(index)))
    return false;
  const split = datetime.split(/T/i);
  return split.length === 2 && IsDate2(split[0]) && IsTime(split[1]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/duration.mjs
var Duration = /^P((\d+Y(\d+M(\d+D)?)?|\d+M(\d+D)?|\d+D)(T(\d+H(\d+M(\d+S)?)?|\d+M(\d+S)?|\d+S))?|T(\d+H(\d+M(\d+S)?)?|\d+M(\d+S)?|\d+S)|\d+W)$/;
function IsDuration(value) {
  return Duration.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/email.mjs
var Email = /^(?:[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[^"\\]|\\[\x20-\x7e])*")@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*|\[(?:IPv6:[a-f0-9:]+|(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])(?:\.(?:25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])){3})\])$/i;
function IsEmail(value) {
  return Email.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/pattern/pattern.mjs
var RE_RULE_HYPHEN_PLACEMENT = /^(?!-).*(?<!-)$/;
var RE_RULE_NOT_RESERVED_ACE = /^(?!..--)/;
var RE_ASCII_LDH = /^[a-zA-Z0-9-]*$/;
var RE_NON_ASCII = /[^\p{ASCII}]/u;
var RE_ASCII_DIGIT = /[0-9]/;
var RE_ARABIC_INDIC_DIGIT = /[\u{0660}-\u{0669}]/u;
var RE_EXT_ARABIC_INDIC_DIGIT = /[\u{06f0}-\u{06f9}]/u;
var RE_COMMON_SEPARATOR = /[\u{002e}\u{002c}\u{003a}\u{002f}]/u;
var RE_EUROPEAN_SEPARATOR = /[\u{002d}\u{002b}]/u;
var RE_MARK_NONSPACING = /\p{Mn}/u;
var RE_MARK_SPACING_COMBINING = /\p{Mc}/u;
var RE_COMBINING_MARK = /[\p{Mn}\p{Mc}\p{Me}]/u;
var RE_LETTER = /\p{L}/u;
var RE_NUMBER_DECIMAL = /\p{Nd}/u;
var RE_SCRIPT_GREEK = /\p{Script=Greek}/u;
var RE_SCRIPT_HEBREW = /\p{Script=Hebrew}/u;
var RE_SCRIPT_JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
var RE_SCRIPT_ARABIC_LETTER = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Mandaic}]/u;
var RE_VIRAMA = /[\u{094d}\u{09cd}\u{0a4d}\u{0acd}\u{0b4d}\u{0bcd}\u{0c4d}\u{0ccd}\u{0d3b}\u{0d3c}\u{0d4d}\u{0dca}\u{1b44}\u{1baa}\u{1bab}\u{a9c0}\u{11046}\u{1107f}\u{110b9}\u{11133}\u{11134}\u{111c0}\u{11235}\u{1134d}\u{11442}\u{114c2}\u{115bf}\u{1163f}\u{116b6}\u{11c3f}\u{11d44}\u{11d45}]/u;
var RE_RFC5892_DISALLOWED = /[\u{0640}\u{07fa}\u{302e}\u{302f}\u{3031}\u{3032}\u{3033}\u{3034}\u{3035}\u{303b}]/u;
var RE_CONTEXTO_EXCEPTIONS = /[\u{00b7}\u{0375}\u{05f3}\u{05f4}\u{200c}\u{200d}\u{30fb}]/u;
var RE_PVALID_EXCEPTIONS = /[\u{00df}\u{03c2}\u{06fd}\u{06fe}\u{0f0b}\u{3007}]/u;
var RE_EUROPEAN_NUMBER = new RegExp([
  RE_ASCII_DIGIT,
  RE_EXT_ARABIC_INDIC_DIGIT
].map((regexp) => regexp.source).join("|"), "u");
var RE_PERMITTED_CATEGORY = new RegExp([
  RE_LETTER,
  RE_EUROPEAN_SEPARATOR,
  RE_COMMON_SEPARATOR,
  RE_NUMBER_DECIMAL,
  RE_MARK_NONSPACING,
  RE_MARK_SPACING_COMBINING,
  RE_CONTEXTO_EXCEPTIONS,
  RE_PVALID_EXCEPTIONS
].map((regexp) => regexp.source).join("|"), "u");

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/label/ascii.mjs
function IsAsciiLabel(value) {
  return RE_RULE_HYPHEN_PLACEMENT.test(value) && RE_RULE_NOT_RESERVED_ACE.test(value) && RE_ASCII_LDH.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/format/puny.mjs
var PUNYCODE_BASE = 36;
var PUNYCODE_TMIN = 1;
var PUNYCODE_TMAX = 26;
var PUNYCODE_SKEW = 38;
var PUNYCODE_DAMP = 700;
var PUNYCODE_INITIAL_BIAS = 72;
var PUNYCODE_INITIAL_N = 128;
function ThrowDontCare() {
  throw null;
}
function IsAcePrefixed(value) {
  return value.toLowerCase().startsWith("xn--");
}
function Adapt(delta, numPoints, firstTime) {
  delta = firstTime ? Math.floor(delta / PUNYCODE_DAMP) : delta >> 1;
  delta += Math.floor(delta / numPoints);
  let k = 0;
  while (delta > (PUNYCODE_BASE - PUNYCODE_TMIN) * PUNYCODE_TMAX >> 1) {
    delta = Math.floor(delta / (PUNYCODE_BASE - PUNYCODE_TMIN));
    k += PUNYCODE_BASE;
  }
  return k + Math.floor((PUNYCODE_BASE - PUNYCODE_TMIN + 1) * delta / (delta + PUNYCODE_SKEW));
}
function Decode2(value) {
  const output = [];
  let n = PUNYCODE_INITIAL_N;
  let i = 0;
  let bias = PUNYCODE_INITIAL_BIAS;
  const delimIdx = value.lastIndexOf("-");
  if (delimIdx > 0) {
    for (let j = 0;j < delimIdx; j++) {
      const cp = value.charCodeAt(j);
      if (cp >= 128)
        ThrowDontCare();
      output.push(cp);
    }
  }
  let inIdx = delimIdx < 0 ? 0 : delimIdx + 1;
  while (inIdx < value.length) {
    const oldi = i;
    let w = 1;
    let k = PUNYCODE_BASE;
    while (true) {
      if (inIdx >= value.length)
        ThrowDontCare();
      const ch = value.charCodeAt(inIdx++);
      let digit;
      if (ch >= 97 && ch <= 122)
        digit = ch - 97;
      else if (ch >= 48 && ch <= 57)
        digit = ch - 48 + 26;
      else
        ThrowDontCare();
      i += digit * w;
      const t = k <= bias ? PUNYCODE_TMIN : k >= bias + PUNYCODE_TMAX ? PUNYCODE_TMAX : k - bias;
      if (digit < t)
        break;
      w *= PUNYCODE_BASE - t;
      k += PUNYCODE_BASE;
    }
    const outLen = output.length + 1;
    bias = Adapt(i - oldi, outLen, oldi === 0);
    n += Math.floor(i / outLen);
    i %= outLen;
    output.splice(i, 0, n);
    i++;
  }
  return String.fromCodePoint(...output);
}
function DigitToChar(digit) {
  return digit < 26 ? String.fromCharCode(digit + 97) : String.fromCharCode(digit - 26 + 48);
}
var RE_REPLACE_NON_ASCII = new RegExp(RE_NON_ASCII.source, "gu");
function Encode2(input) {
  const basic = input.replace(RE_REPLACE_NON_ASCII, "");
  const basicLength = basic.length;
  const result = basicLength > 0 ? [basic, "-"] : [];
  const codePoints = Array.from(input, (char) => char.codePointAt(0));
  let n = PUNYCODE_INITIAL_N;
  let delta = 0;
  let bias = PUNYCODE_INITIAL_BIAS;
  let handledCPCount = basicLength;
  while (handledCPCount < codePoints.length) {
    let m = Infinity;
    for (const cp of codePoints) {
      if (cp >= n && cp < m)
        m = cp;
    }
    delta += (m - n) * (handledCPCount + 1);
    n = m;
    for (const cp of codePoints) {
      if (cp < n)
        delta++;
      if (cp === n) {
        let q = delta;
        for (let k = PUNYCODE_BASE;; k += PUNYCODE_BASE) {
          const t = k <= bias ? PUNYCODE_TMIN : k >= bias + PUNYCODE_TMAX ? PUNYCODE_TMAX : k - bias;
          if (q < t)
            break;
          const digit = t + (q - t) % (PUNYCODE_BASE - t);
          result.push(DigitToChar(digit));
          q = Math.floor((q - t) / (PUNYCODE_BASE - t));
        }
        result.push(DigitToChar(q));
        bias = Adapt(delta, handledCPCount + 1, handledCPCount === basicLength);
        delta = 0;
        handledCPCount++;
      }
    }
    delta++;
    n++;
  }
  return result.join("");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/format/bidi.mjs
var RE_RTL_ALLOWED = /^(?:R|AL|AN|EN|ES|CS|ET|ON|BN|NSM)$/;
var RE_LTR_ALLOWED = /^(?:L|EN|ES|CS|ET|ON|BN|NSM)$/;
var RE_RTL_CLASSES = /^(?:R|AL|AN)$/;
function HasBidiChars(value) {
  if (IsAcePrefixed(value)) {
    try {
      return HasRightToLeftCharacters(Decode2(value.slice(4).toLowerCase()));
    } catch {
      return false;
    }
  }
  return HasRightToLeftCharacters(value);
}
function GetBidiClass(codePoint) {
  const char = String.fromCodePoint(codePoint);
  return RE_EUROPEAN_NUMBER.test(char) ? "EN" : RE_ARABIC_INDIC_DIGIT.test(char) ? "AN" : RE_MARK_NONSPACING.test(char) ? "NSM" : RE_SCRIPT_HEBREW.test(char) ? "R" : RE_SCRIPT_ARABIC_LETTER.test(char) ? "AL" : RE_LETTER.test(char) ? "L" : "ON";
}
function HasRightToLeftCharacters(value) {
  for (const ch of value)
    if (RE_RTL_CLASSES.test(GetBidiClass(ch.codePointAt(0))))
      return true;
  return false;
}
function SatisfiesBidiRule(value) {
  let isRtl = false;
  let allowed = RE_LTR_ALLOWED;
  let sawEN = false;
  let sawAN = false;
  let isFirst = true;
  for (const ch of value) {
    const bidiClass = GetBidiClass(ch.codePointAt(0));
    if (isFirst) {
      if (bidiClass !== "L" && bidiClass !== "R" && bidiClass !== "AL")
        return false;
      isRtl = bidiClass === "R" || bidiClass === "AL";
      allowed = isRtl ? RE_RTL_ALLOWED : RE_LTR_ALLOWED;
      isFirst = false;
    }
    if (!allowed.test(bidiClass))
      return false;
    if (bidiClass === "EN")
      sawEN = true;
    else if (bidiClass === "AN")
      sawAN = true;
  }
  if (isRtl && sawEN && sawAN)
    return false;
  return true;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/label/unicode.mjs
function ExceedsMaxALabelLength(value) {
  return RE_NON_ASCII.test(value) && Encode2(value).length + 4 > 63;
}
function HasInvalidHyphens(chars) {
  if (chars[0] === "-" || chars[chars.length - 1] === "-")
    return true;
  return chars.slice(2).join("").startsWith("--");
}
function IsUnicodeLabel(value) {
  if (ExceedsMaxALabelLength(value))
    return false;
  if (HasRightToLeftCharacters(value) && !SatisfiesBidiRule(value))
    return false;
  const chars = [...value];
  const codePoints = chars.map((c) => c.codePointAt(0));
  const length = codePoints.length;
  if (HasInvalidHyphens(chars))
    return false;
  if (RE_COMBINING_MARK.test(chars[0]))
    return false;
  let hasJapanese = false;
  for (let i = 0;i < length; i++) {
    const codePoint = codePoints[i];
    const char = chars[i];
    if (RE_RFC5892_DISALLOWED.test(char))
      return false;
    if (!RE_PERMITTED_CATEGORY.test(char))
      return false;
    if (RE_SCRIPT_JAPANESE.test(char))
      hasJapanese = true;
    const prev = codePoints[i - 1], next = codePoints[i + 1];
    switch (codePoint) {
      case 183:
        if (prev !== 108 || next !== 108)
          return false;
        break;
      case 885:
        if (!next || !RE_SCRIPT_GREEK.test(chars[i + 1]))
          return false;
        break;
      case 1523:
      case 1524:
        if (!prev || !RE_SCRIPT_HEBREW.test(chars[i - 1]))
          return false;
        break;
      case 8204:
        if (!prev || prev < 128 && !RE_VIRAMA.test(chars[i - 1]))
          return false;
        break;
      case 8205:
        if (!prev || !RE_VIRAMA.test(chars[i - 1]))
          return false;
        break;
      case 12539:
        break;
    }
  }
  if (value.includes("・") && !hasJapanese)
    return false;
  return true;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/label/puny.mjs
function IsPunyLabel(value) {
  if (!IsAcePrefixed(value))
    return false;
  try {
    const body = value.slice(4).toLowerCase();
    if (body.lastIndexOf("-") === 0)
      return false;
    const decoded = Decode2(body);
    if (!RE_NON_ASCII.test(decoded))
      return false;
    return IsUnicodeLabel(decoded);
  } catch {
    return false;
  }
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/hostname.mjs
function IsValidLabelLength(value) {
  return value.length > 0 && value.length <= 63;
}
function IsLabel(value) {
  return IsValidLabelLength(value) && (IsPunyLabel(value) || IsAsciiLabel(value));
}
function IsHostname(value) {
  if (value.length === 0 || value.length > 253)
    return false;
  if (value.charCodeAt(value.length - 1) === 46)
    return false;
  return value.split(".").every((label) => IsLabel(label));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idna/idn-hostname.mjs
function IsValidLabelLength2(value) {
  return value.length > 0 && value.length <= 63;
}
function IsLabel2(value) {
  return IsValidLabelLength2(value) && (IsPunyLabel(value) || IsUnicodeLabel(value));
}
function NormalizeHostname(value) {
  return value.replace(/[\uff01-\uff5e]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 65248)).normalize("NFC").replace(/[\u00ad\u034f\u180b-\u180d\u200b\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/gu, "").replace(/[\u002E\u3002\uFF0E\uFF61]/g, ".");
}
function IsIdnHostname(value) {
  if (value.length === 0 || value.includes(" "))
    return false;
  const normalized = NormalizeHostname(value);
  if (normalized.length > 253)
    return false;
  const labels = normalized.split(".");
  const hasBidiChars = labels.some((label) => HasBidiChars(label));
  return labels.every((label) => IsLabel2(label) && (!hasBidiChars || SatisfiesBidiRule(label)));
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/hostname.mjs
function IsHostname2(value) {
  return IsHostname(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idn_email.mjs
var IdnEmail = /^(?:[A-Za-z0-9!#$%&'*+\/=?^_`{|}~\u{0080}-\u{10FFFF}-]+(?:\.[A-Za-z0-9!#$%&'*+\/=?^_`{|}~\u{0080}-\u{10FFFF}-]+)*|"(?:[^"\\]|\\.)*")@[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,62})(?<!-)(?:\.[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,62})(?<!-))*$/iu;
function IsIdnEmail(value) {
  return IdnEmail.test(value.normalize("NFC"));
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/idn_hostname.mjs
function IsIdnHostname2(value) {
  return IsIdnHostname(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/ipv4.mjs
var IPv4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
function IsIPv4(value) {
  return IPv4.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/ipv6.mjs
var IPv6 = /^(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:)?[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)$/i;
function IsIPv6(value) {
  return IPv6.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/iri_reference.mjs
var InvalidIriReferenceChars = /[\x00-\x20\x7f"<>\^`{|}\\]|%(?![0-9a-fA-F]{2})/;
var MalformedScheme = /^(?:[a-z][a-z\d+\-.]*\/\/|(?!(?:[a-z][a-z\d+\-.]*:))[^/?#]*:)/i;
var MultipleAuthorityAtSigns = /^(?:[a-z][a-z\d+\-.]*:)?\/\/[^/?#@]*@[^/?#@]*@/i;
var BracketedPath = /^(?:[a-z][a-z\d+\-.]*:\/\/[^/?#]*\/|\/\/[^/?#]*\/|[a-z][a-z\d+\-.]*:(?!\/\/)|(?![a-z][a-z\d+\-.]*:|\/\/))[^?#]*[\[\]]/i;
function IsIriReference(value) {
  return !InvalidIriReferenceChars.test(value) && !MalformedScheme.test(value) && !MultipleAuthorityAtSigns.test(value) && !BracketedPath.test(value) && URL.canParse(value, "http://example.com");
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/iri.mjs
var AbsoluteIriScheme = /^[a-z][a-z\d+\-.]*:/i;
function IsIri(value) {
  return AbsoluteIriScheme.test(value) && IsIriReference(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/json_pointer_uri_fragment.mjs
var JsonPointerUriFragment = /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i;
function IsJsonPointerUriFragment(value) {
  return JsonPointerUriFragment.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/json_pointer.mjs
var JsonPointer = /^(?:\/(?:[^~/]|~0|~1)*)*$/;
function IsJsonPointer(value) {
  return JsonPointer.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/regex.mjs
function IsRegex(value) {
  try {
    new RegExp(value, "u");
    return true;
  } catch {
    return false;
  }
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/relative_json_pointer.mjs
var RelativeJsonPointer = /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/;
function IsRelativeJsonPointer(value) {
  return RelativeJsonPointer.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/uri_reference.mjs
var UriReference = /^(?:[a-z][a-z0-9+\-.]*:(?:\/\/(?:(?:[-a-z0-9._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:[\da-f]{1,4}:){6}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|::(?:[\da-f]{1,4}:){5}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:[\da-f]{1,4})?::(?:[\da-f]{1,4}:){4}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,1}[\da-f]{1,4})?::(?:[\da-f]{1,4}:){3}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,2}[\da-f]{1,4})?::(?:[\da-f]{1,4}:){2}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,3}[\da-f]{1,4})?::[\da-f]{1,4}:(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,4}[\da-f]{1,4})?::(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,5}[\da-f]{1,4})?::[\da-f]{1,4}|(?:(?:[\da-f]{1,4}:){0,6}[\da-f]{1,4})?::)|v[0-9a-f]+\.[-a-z0-9._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|(?:[-a-z0-9._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:\/\/(?:(?:[-a-z0-9._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:[\da-f]{1,4}:){6}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|::(?:[\da-f]{1,4}:){5}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:[\da-f]{1,4})?::(?:[\da-f]{1,4}:){4}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,1}[\da-f]{1,4})?::(?:[\da-f]{1,4}:){3}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,2}[\da-f]{1,4})?::(?:[\da-f]{1,4}:){2}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,3}[\da-f]{1,4})?::[\da-f]{1,4}:(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,4}[\da-f]{1,4})?::(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,5}[\da-f]{1,4})?::[\da-f]{1,4}|(?:(?:[\da-f]{1,4}:){0,6}[\da-f]{1,4})?::)|v[0-9a-f]+\.[-a-z0-9._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|(?:[-a-z0-9._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[-a-z0-9._~!$&'()*+,;=@]|%[0-9a-f]{2})+(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?)(?:\?(?:[-a-z0-9._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[-a-z0-9._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
function IsUriReference(value) {
  return UriReference.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/uri_template.mjs
var UriTemplate = /^(?:(?:[^\x00-\x20"<>%\\^`{|}\x7f]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?:\.(?:[a-z0-9_]|%[0-9a-f]{2})+)*(?::[1-9]\d{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?:\.(?:[a-z0-9_]|%[0-9a-f]{2})+)*(?::[1-9]\d{0,3}|\*)?)*\})*$/i;
function IsUriTemplate(value) {
  return UriTemplate.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/uri.mjs
var Uri = /^[a-z][a-z0-9+\-.]*:(?:\/\/(?:(?:[-a-z0-9._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:[\da-f]{1,4}:){6}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|::(?:[\da-f]{1,4}:){5}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:[\da-f]{1,4})?::(?:[\da-f]{1,4}:){4}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,1}[\da-f]{1,4})?::(?:[\da-f]{1,4}:){3}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,2}[\da-f]{1,4})?::(?:[\da-f]{1,4}:){2}(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,3}[\da-f]{1,4})?::[\da-f]{1,4}:(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,4}[\da-f]{1,4})?::(?:[\da-f]{1,4}:[\da-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d))|(?:(?:[\da-f]{1,4}:){0,5}[\da-f]{1,4})?::[\da-f]{1,4}|(?:(?:[\da-f]{1,4}:){0,6}[\da-f]{1,4})?::)|v[0-9a-f]+\.[-a-z0-9._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)|(?:[-a-z0-9._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[-a-z0-9._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[-a-z0-9._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[-a-z0-9._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
function IsUri(value) {
  return Uri.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/url.mjs
function IsUrl(value) {
  return URL.canParse(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/uuid.mjs
var Uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function IsUuid(value) {
  return Uuid.test(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/format/_registry.mjs
var formats = new Map;
function Clear() {
  formats.clear();
}
function Test(format, value) {
  return formats.get(format)?.(value) ?? true;
}
function Reset() {
  Clear();
  formats.set("date-time", IsDateTime);
  formats.set("date", IsDate2);
  formats.set("duration", IsDuration);
  formats.set("email", IsEmail);
  formats.set("hostname", IsHostname2);
  formats.set("idn-email", IsIdnEmail);
  formats.set("idn-hostname", IsIdnHostname2);
  formats.set("ipv4", IsIPv4);
  formats.set("ipv6", IsIPv6);
  formats.set("iri-reference", IsIriReference);
  formats.set("iri", IsIri);
  formats.set("json-pointer-uri-fragment", IsJsonPointerUriFragment);
  formats.set("json-pointer", IsJsonPointer);
  formats.set("regex", IsRegex);
  formats.set("relative-json-pointer", IsRelativeJsonPointer);
  formats.set("time", IsTime);
  formats.set("uri-reference", IsUriReference);
  formats.set("uri-template", IsUriTemplate);
  formats.set("uri", IsUri);
  formats.set("url", IsUrl);
  formats.set("uuid", IsUuid);
}
Reset();
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/format.mjs
function CheckFormat(_stack, _context, schema, value) {
  return Test(schema.format, value);
}
function ErrorFormat(stack, context, schemaPath, instancePath, schema, value) {
  return CheckFormat(stack, context, schema, value) || context.AddError("format", schemaPath, instancePath, { format: schema.format });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/if.mjs
function CheckIf(stack, context, schema, value) {
  const thenSchema = IsThen(schema) ? schema.then : true;
  const elseSchema = IsElse(schema) ? schema.else : true;
  return CheckSchema(stack, context, schema.if, value) ? CheckSchema(stack, context, thenSchema, value) : CheckSchema(stack, context, elseSchema, value);
}
function ErrorIf(stack, context, schemaPath, instancePath, schema, value) {
  const thenSchema = IsThen(schema) ? schema.then : true;
  const elseSchema = IsElse(schema) ? schema.else : true;
  const trueContext = new ErrorContext;
  const isIf = ErrorSchema(stack, trueContext, `${schemaPath}/if`, instancePath, schema.if, value) ? ErrorSchema(stack, trueContext, `${schemaPath}/then`, instancePath, thenSchema, value) || context.AddError("if", schemaPath, instancePath, { failingKeyword: "then" }) : ErrorSchema(stack, context, `${schemaPath}/else`, instancePath, elseSchema, value) || context.AddError("if", schemaPath, instancePath, { failingKeyword: "else" });
  if (isIf)
    context.Merge([trueContext]);
  return isIf;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/items.mjs
function CheckItemsSized(stack, context, schema, value) {
  return Every(schema.items, 0, (schema, index) => {
    return IsLessEqualThan(value.length, index) || CheckSchemaPushStack(stack, context, schema, value[index]) && context.AddIndex(index);
  });
}
function ErrorItemsSized(stack, context, schemaPath, instancePath, schema, value) {
  return EveryAll(schema.items, 0, (schema, index) => {
    const nextSchemaPath = `${schemaPath}/items/${index}`;
    const nextInstancePath = `${instancePath}/${index}`;
    return IsLessEqualThan(value.length, index) || ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema, value[index]) && context.AddIndex(index);
  });
}
function CheckItemsUnsized(stack, context, schema, value) {
  const offset = IsPrefixItems(schema) ? schema.prefixItems.length : 0;
  return Every(value, offset, (element, index) => {
    return CheckSchemaPushStack(stack, context, schema.items, element) && context.AddIndex(index);
  });
}
function ErrorItemsUnsized(stack, context, schemaPath, instancePath, schema, value) {
  const offset = IsPrefixItems(schema) ? schema.prefixItems.length : 0;
  return EveryAll(value, offset, (element, index) => {
    const nextSchemaPath = `${schemaPath}/items`;
    const nextInstancePath = `${instancePath}/${index}`;
    return ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema.items, element) && context.AddIndex(index);
  });
}
function CheckItems(stack, context, schema, value) {
  return IsItemsSized(schema) ? CheckItemsSized(stack, context, schema, value) : CheckItemsUnsized(stack, context, schema, value);
}
function ErrorItems(stack, context, schemaPath, instancePath, schema, value) {
  return IsItemsSized(schema) ? ErrorItemsSized(stack, context, schemaPath, instancePath, schema, value) : ErrorItemsUnsized(stack, context, schemaPath, instancePath, schema, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/maxContains.mjs
function IsValid3(schema) {
  return IsContains(schema);
}
function CheckMaxContains(stack, context, schema, value) {
  if (!IsValid3(schema))
    return true;
  const count = Counted(value, (item) => CheckSchema(stack, context, schema.contains, item));
  return IsLessEqualThan(count, schema.maxContains);
}
function ErrorMaxContains(stack, context, schemaPath, instancePath, schema, value) {
  const minContains = IsMinContains(schema) ? schema.minContains : 1;
  return CheckMaxContains(stack, context, schema, value) || context.AddError("contains", schemaPath, instancePath, { minContains, maxContains: schema.maxContains });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/maximum.mjs
function CheckMaximum(_stack, _context, schema, value) {
  return IsLessEqualThan(value, schema.maximum);
}
function ErrorMaximum(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMaximum(stack, context, schema, value) || context.AddError("maximum", schemaPath, instancePath, { comparison: "<=", limit: schema.maximum });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/maxItems.mjs
function CheckMaxItems(_stack, _context, schema, value) {
  return IsLessEqualThan(value.length, schema.maxItems);
}
function ErrorMaxItems(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMaxItems(stack, context, schema, value) || context.AddError("maxItems", schemaPath, instancePath, { limit: schema.maxItems });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/maxLength.mjs
function CheckMaxLength(_stack, _context, schema, value) {
  return IsMaxLength2(value, schema.maxLength);
}
function ErrorMaxLength(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMaxLength(stack, context, schema, value) || context.AddError("maxLength", schemaPath, instancePath, { limit: schema.maxLength });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/maxProperties.mjs
function CheckMaxProperties(_stack, _context, schema, value) {
  return IsLessEqualThan(Keys(value).length, schema.maxProperties);
}
function ErrorMaxProperties(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMaxProperties(stack, context, schema, value) || context.AddError("maxProperties", schemaPath, instancePath, { limit: schema.maxProperties });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/minContains.mjs
function IsValid4(schema) {
  return IsContains(schema);
}
function CheckMinContains(stack, context, schema, value) {
  if (!IsValid4(schema))
    return true;
  const count = Counted(value, (item, index) => CheckSchema(stack, context, schema.contains, item) && context.AddIndex(index));
  return IsGreaterEqualThan(count, schema.minContains);
}
function ErrorMinContains(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMinContains(stack, context, schema, value) || context.AddError("contains", schemaPath, instancePath, { minContains: schema.minContains });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/minimum.mjs
function CheckMinimum(_stack, _context, schema, value) {
  return IsGreaterEqualThan(value, schema.minimum);
}
function ErrorMinimum(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMinimum(stack, context, schema, value) || context.AddError("minimum", schemaPath, instancePath, { comparison: ">=", limit: schema.minimum });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/minItems.mjs
function CheckMinItems(_stack, _context, schema, value) {
  return IsGreaterEqualThan(value.length, schema.minItems);
}
function ErrorMinItems(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMinItems(stack, context, schema, value) || context.AddError("minItems", schemaPath, instancePath, { limit: schema.minItems });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/minLength.mjs
function CheckMinLength(_stack, _context, schema, value) {
  return IsMinLength2(value, schema.minLength);
}
function ErrorMinLength(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMinLength(stack, context, schema, value) || context.AddError("minLength", schemaPath, instancePath, { limit: schema.minLength });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/minProperties.mjs
function CheckMinProperties(_stack, _context, schema, value) {
  return IsGreaterEqualThan(Keys(value).length, schema.minProperties);
}
function ErrorMinProperties(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMinProperties(stack, context, schema, value) || context.AddError("minProperties", schemaPath, instancePath, { limit: schema.minProperties });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/multipleOf.mjs
function CheckMultipleOf(_stack, _context, schema, value) {
  return IsMultipleOf(value, schema.multipleOf);
}
function ErrorMultipleOf(stack, context, schemaPath, instancePath, schema, value) {
  return CheckMultipleOf(stack, context, schema, value) || context.AddError("multipleOf", schemaPath, instancePath, { multipleOf: schema.multipleOf });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/not.mjs
function CheckNot(stack, context, schema, value) {
  const nextContext = new CheckContext;
  const isSchema = !CheckSchema(stack, nextContext, schema.not, value);
  const isNot = isSchema && context.Merge([nextContext]);
  return isNot;
}
function ErrorNot(stack, context, schemaPath, instancePath, schema, value) {
  return CheckNot(stack, context, schema, value) || context.AddError("not", schemaPath, instancePath, {});
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/oneOf.mjs
function CheckOneOf(stack, context, schema, value) {
  const passedContexts = schema.oneOf.reduce((result, schema) => {
    const nextContext = new CheckContext;
    return CheckSchema(stack, nextContext, schema, value) ? [...result, nextContext] : result;
  }, []);
  return IsEqual(passedContexts.length, 1) && context.Merge(passedContexts);
}
function ErrorOneOf(stack, context, schemaPath, instancePath, schema, value) {
  const failedContexts = [];
  const passingSchemas = [];
  const passedContexts = schema.oneOf.reduce((result, schema, index) => {
    const nextContext = new ErrorContext;
    const nextSchemaPath = `${schemaPath}/oneOf/${index}`;
    const isSchema = ErrorSchema(stack, nextContext, nextSchemaPath, instancePath, schema, value);
    if (isSchema)
      passingSchemas.push(index);
    if (!isSchema)
      failedContexts.push(nextContext);
    return isSchema ? [...result, nextContext] : result;
  }, []);
  const isOneOf = IsEqual(passedContexts.length, 1) && context.Merge(passedContexts);
  if (!isOneOf && IsEqual(passingSchemas.length, 0))
    failedContexts.forEach((failed) => context.AddErrors(failed.GetErrors()));
  return isOneOf || context.AddError("oneOf", schemaPath, instancePath, { passingSchemas });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/pattern.mjs
function CheckPattern(_stack, _context, schema, value) {
  const regexp = IsString(schema.pattern) ? UnicodeRegExp(schema.pattern) : schema.pattern;
  return regexp.test(value);
}
function ErrorPattern(stack, context, schemaPath, instancePath, schema, value) {
  return CheckPattern(stack, context, schema, value) || context.AddError("pattern", schemaPath, instancePath, { pattern: schema.pattern });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/patternProperties.mjs
function CheckPatternProperties(stack, context, schema, value) {
  return Every(Entries(schema.patternProperties), 0, ([pattern, schema]) => {
    const regexp = UnicodeRegExp(pattern);
    return Every(Entries(value), 0, ([key, prop]) => {
      return !regexp.test(key) || CheckSchemaPushStack(stack, context, schema, prop) && context.AddKey(key);
    });
  });
}
function ErrorPatternProperties(stack, context, schemaPath, instancePath, schema, value) {
  return EveryAll(Entries(schema.patternProperties), 0, ([pattern, schema]) => {
    const nextSchemaPath = `${schemaPath}/patternProperties/${EncodeFragment(pattern)}`;
    const regexp = UnicodeRegExp(pattern);
    return EveryAll(Entries(value), 0, ([key, value]) => {
      const nextInstancePath = `${instancePath}/${EncodeFragment(key)}`;
      const notKey = !regexp.test(key);
      return notKey || ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema, value) && context.AddKey(key);
    });
  });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/prefixItems.mjs
function CheckPrefixItems(stack, context, schema, value) {
  return IsEqual(value.length, 0) || Every(schema.prefixItems, 0, (schema, index) => {
    return IsLessEqualThan(value.length, index) || CheckSchemaPushStack(stack, context, schema, value[index]) && context.AddIndex(index);
  });
}
function ErrorPrefixItems(stack, context, schemaPath, instancePath, schema, value) {
  return IsEqual(value.length, 0) || EveryAll(schema.prefixItems, 0, (schema, index) => {
    const nextSchemaPath = `${schemaPath}/prefixItems/${index}`;
    const nextInstancePath = `${instancePath}/${index}`;
    return IsLessEqualThan(value.length, index) || ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema, value[index]) && context.AddIndex(index);
  });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/_exact_optional.mjs
function IsExactOptional(required, key) {
  return required.includes(key) || Get().exactOptionalPropertyTypes;
}
function InexactOptionalCheck(value, key) {
  return IsUndefined(value[key]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/properties.mjs
function CheckProperties(stack, context, schema, value) {
  const required = IsRequired(schema) ? schema.required : [];
  const isProperties = Every(Entries(schema.properties), 0, ([key, schema]) => {
    const isProperty = !HasPropertyKey(value, key) || CheckSchemaPushStack(stack, context, schema, value[key]) && context.AddKey(key);
    return IsExactOptional(required, key) ? isProperty : InexactOptionalCheck(value, key) || isProperty;
  });
  return isProperties;
}
function ErrorProperties(stack, context, schemaPath, instancePath, schema, value) {
  const required = IsRequired(schema) ? schema.required : [];
  const isProperties = EveryAll(Entries(schema.properties), 0, ([key, schema]) => {
    const nextSchemaPath = `${schemaPath}/properties/${EncodeFragment(key)}`;
    const nextInstancePath = `${instancePath}/${EncodeFragment(key)}`;
    const isProperty = () => !HasPropertyKey(value, key) || ErrorSchemaPushStack(stack, context, nextSchemaPath, nextInstancePath, schema, value[key]) && context.AddKey(key);
    return IsExactOptional(required, key) ? isProperty() : InexactOptionalCheck(value, key) || isProperty();
  });
  return isProperties;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/propertyNames.mjs
function CheckPropertyNames(stack, context, schema, value) {
  return Every(Keys(value), 0, (key, _index) => CheckSchema(stack, context, schema.propertyNames, key));
}
function ErrorPropertyNames(stack, context, schemaPath, instancePath, schema, value) {
  const propertyNames = [];
  const isPropertyNames = EveryAll(Keys(value), 0, (key, _index) => {
    const nextInstancePath = `${instancePath}/${EncodeFragment(key)}`;
    const nextSchemaPath = `${schemaPath}/propertyNames`;
    const isPropertyName = ErrorSchema(stack, context, nextSchemaPath, nextInstancePath, schema.propertyNames, key);
    if (!isPropertyName)
      propertyNames.push(key);
    return isPropertyName;
  });
  return isPropertyNames || context.AddError("propertyNames", schemaPath, instancePath, { propertyNames });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/recursiveRef.mjs
function CheckRecursiveRef(stack, context, schema, value) {
  const target = RecursiveRef(stack, schema) ?? false;
  const nextStack = target ? { ...stack, pendingResource: true } : stack;
  return IsSchema2(target) && CheckSchema(nextStack, context, target, value);
}
function ErrorRecursiveRef(stack, context, schemaPath, instancePath, schema, value) {
  const target = RecursiveRef(stack, schema) ?? false;
  const nextStack = target ? { ...stack, pendingResource: true } : stack;
  return IsSchema2(target) && ErrorSchema(nextStack, context, schemaPath, instancePath, target, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/ref.mjs
function CheckRef(stack, context, schema, value) {
  const result = Ref2(stack, schema);
  const target = result.schema ?? false;
  const nextContext = new CheckContext;
  const valid = IsSchema2(target) && CheckSchema(result.stack, nextContext, target, value);
  if (valid)
    context.Merge([nextContext]);
  return valid;
}
function ErrorRef(stack, context, schemaPath, instancePath, schema, value) {
  const result = Ref2(stack, schema);
  const target = result.schema ?? false;
  const nextContext = new ErrorContext;
  const valid = IsSchema2(target) && ErrorSchema(result.stack, nextContext, schemaPath, instancePath, target, value);
  if (valid)
    context.Merge([nextContext]);
  if (!valid)
    context.AddErrors(nextContext.GetErrors());
  return valid;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/required.mjs
function CheckRequired(_stack, _context, schema, value) {
  return Every(schema.required, 0, (key) => HasPropertyKey(value, key));
}
function ErrorRequired(_stack, context, schemaPath, instancePath, schema, value) {
  const requiredProperties = [];
  const isRequired = EveryAll(schema.required, 0, (key) => {
    const hasKey = HasPropertyKey(value, key);
    if (!hasKey)
      requiredProperties.push(key);
    return hasKey;
  });
  return isRequired || context.AddError("required", schemaPath, instancePath, { requiredProperties });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/type.mjs
function CheckTypeName(_stack, _context, type, _schema, value) {
  return IsEqual(type, "object") ? IsObjectNotArray(value) : IsEqual(type, "array") ? IsArray(value) : IsEqual(type, "boolean") ? IsBoolean(value) : IsEqual(type, "integer") ? IsInteger(value) : IsEqual(type, "number") ? IsNumber(value) : IsEqual(type, "null") ? IsNull(value) : IsEqual(type, "string") ? IsString(value) : IsEqual(type, "bigint") ? IsBigInt(value) : IsEqual(type, "constructor") ? IsConstructor(value) : IsEqual(type, "function") ? IsFunction(value) : IsEqual(type, "symbol") ? IsSymbol(value) : IsEqual(type, "undefined") ? IsUndefined(value) : IsEqual(type, "void") ? IsUndefined(value) : true;
}
function CheckTypeNames(stack, context, types, schema, value) {
  return Some(types, (type) => CheckTypeName(stack, context, type, schema, value));
}
function CheckType(stack, context, schema, value) {
  return IsArray(schema.type) ? CheckTypeNames(stack, context, schema.type, schema, value) : CheckTypeName(stack, context, schema.type, schema, value);
}
function ErrorType(stack, context, schemaPath, instancePath, schema, value) {
  const isType = IsArray(schema.type) ? CheckTypeNames(stack, context, schema.type, schema, value) : CheckTypeName(stack, context, schema.type, schema, value);
  return isType || context.AddError("type", schemaPath, instancePath, { type: schema.type });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/unevaluatedItems.mjs
function CheckUnevaluatedItems(stack, context, schema, value) {
  const indices = context.GetIndices();
  return Every(value, 0, (item, index) => {
    return (indices.has(index) || CheckSchema(stack, context, schema.unevaluatedItems, item)) && context.AddIndex(index);
  });
}
function ErrorUnevaluatedItems(stack, context, schemaPath, instancePath, schema, value) {
  const indices = context.GetIndices();
  const unevaluatedItems = [];
  const isUnevaluatedItems = EveryAll(value, 0, (item, index) => {
    const nextContext = new ErrorContext;
    const isEvaluatedItem = (indices.has(index) || ErrorSchema(stack, nextContext, schemaPath, instancePath, schema.unevaluatedItems, item)) && context.AddIndex(index);
    if (!isEvaluatedItem)
      unevaluatedItems.push(index);
    return isEvaluatedItem;
  });
  return isUnevaluatedItems || context.AddError("unevaluatedItems", schemaPath, instancePath, { unevaluatedItems });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/unevaluatedProperties.mjs
function CheckUnevaluatedProperties(stack, context, schema, value) {
  const keys = context.GetKeys();
  return Every(Entries(value), 0, ([key, prop]) => {
    return keys.has(key) || CheckSchema(stack, context, schema.unevaluatedProperties, prop) && context.AddKey(key);
  });
}
function ErrorUnevaluatedProperties(stack, context, schemaPath, instancePath, schema, value) {
  const keys = context.GetKeys();
  const unevaluatedProperties = [];
  const isUnevaluatedProperties = EveryAll(Entries(value), 0, ([key, prop]) => {
    const nextContext = new ErrorContext;
    const isEvaluatedProperty = keys.has(key) || ErrorSchema(stack, nextContext, schemaPath, instancePath, schema.unevaluatedProperties, prop) && context.AddKey(key);
    if (!isEvaluatedProperty)
      unevaluatedProperties.push(key);
    return isEvaluatedProperty;
  });
  return isUnevaluatedProperties || context.AddError("unevaluatedProperties", schemaPath, instancePath, { unevaluatedProperties });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/uniqueItems.mjs
function IsValid5(schema) {
  return !IsEqual(schema.uniqueItems, false);
}
function CheckUniqueItems(_stack, _context, schema, value) {
  if (!IsValid5(schema))
    return true;
  const set = new Set(value.map(Hash)).size;
  const isLength = value.length;
  return IsEqual(set, isLength);
}
function ErrorUniqueItems(_stack, context, schemaPath, instancePath, schema, value) {
  if (!IsValid5(schema))
    return true;
  const set = new Set;
  const duplicateItems = value.reduce((result, value, index) => {
    const hash = Hash(value);
    if (set.has(hash))
      return [...result, index];
    set.add(hash);
    return result;
  }, []);
  const isUniqueItems = IsEqual(duplicateItems.length, 0);
  return isUniqueItems || context.AddError("uniqueItems", schemaPath, instancePath, { duplicateItems });
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/schema.mjs
function CheckSchemaPushStack(stack, context, schema, value) {
  return context.Push() && CheckSchema(stack, context, schema, value) && context.Pop();
}
function CheckSchema(stack, context, schema, value) {
  const current = NextStack(stack, schema);
  const result = IsSchemaBoolean(schema) ? CheckSchemaBoolean(current, context, schema, value) : (!IsType(schema) || CheckType(current, context, schema, value)) && (!(IsObject(value) && !IsArray(value)) || (!IsRequired(schema) || CheckRequired(current, context, schema, value)) && (!IsAdditionalProperties(schema) || CheckAdditionalProperties(current, context, schema, value)) && (!IsDependencies(schema) || CheckDependencies(current, context, schema, value)) && (!IsDependentRequired(schema) || CheckDependentRequired(current, context, schema, value)) && (!IsDependentSchemas(schema) || CheckDependentSchemas(current, context, schema, value)) && (!IsPatternProperties(schema) || CheckPatternProperties(current, context, schema, value)) && (!IsProperties(schema) || CheckProperties(current, context, schema, value)) && (!IsPropertyNames(schema) || CheckPropertyNames(current, context, schema, value)) && (!IsMinProperties(schema) || CheckMinProperties(current, context, schema, value)) && (!IsMaxProperties(schema) || CheckMaxProperties(current, context, schema, value))) && (!IsArray(value) || (!IsAdditionalItems(schema) || CheckAdditionalItems(current, context, schema, value)) && (!IsContains(schema) || CheckContains(current, context, schema, value)) && (!IsItems(schema) || CheckItems(current, context, schema, value)) && (!IsMinContains(schema) || CheckMinContains(current, context, schema, value)) && (!IsMaxContains(schema) || CheckMaxContains(current, context, schema, value)) && (!IsMinItems(schema) || CheckMinItems(current, context, schema, value)) && (!IsMaxItems(schema) || CheckMaxItems(current, context, schema, value)) && (!IsPrefixItems(schema) || CheckPrefixItems(current, context, schema, value)) && (!IsUniqueItems(schema) || CheckUniqueItems(current, context, schema, value))) && (!IsString(value) || (!IsMinLength3(schema) || CheckMinLength(current, context, schema, value)) && (!IsMaxLength3(schema) || CheckMaxLength(current, context, schema, value)) && (!IsFormat(schema) || CheckFormat(current, context, schema, value)) && (!IsPattern(schema) || CheckPattern(current, context, schema, value))) && (!(IsNumber(value) || IsBigInt(value)) || (!IsExclusiveMinimum(schema) || CheckExclusiveMinimum(current, context, schema, value)) && (!IsExclusiveMaximum(schema) || CheckExclusiveMaximum(current, context, schema, value)) && (!IsMinimum(schema) || CheckMinimum(current, context, schema, value)) && (!IsMaximum(schema) || CheckMaximum(current, context, schema, value)) && (!IsMultipleOf2(schema) || CheckMultipleOf(current, context, schema, value))) && (!IsRef2(schema) || CheckRef(current, context, schema, value)) && (!IsRecursiveRef(schema) || CheckRecursiveRef(current, context, schema, value)) && (!IsDynamicRef(schema) || CheckDynamicRef(current, context, schema, value)) && (!IsConst(schema) || CheckConst(current, context, schema, value)) && (!IsEnum2(schema) || CheckEnum(current, context, schema, value)) && (!IsIf(schema) || CheckIf(current, context, schema, value)) && (!IsNot(schema) || CheckNot(current, context, schema, value)) && (!IsAllOf(schema) || CheckAllOf(current, context, schema, value)) && (!IsAnyOf(schema) || CheckAnyOf(current, context, schema, value)) && (!IsOneOf(schema) || CheckOneOf(current, context, schema, value)) && (!IsUnevaluatedItems(schema) || (!IsArray(value) || CheckUnevaluatedItems(current, context, schema, value))) && (!IsUnevaluatedProperties(schema) || (!IsObject(value) || CheckUnevaluatedProperties(current, context, schema, value))) && (!IsRefine2(schema) || CheckRefine(current, context, schema, value));
  return result;
}
function ErrorSchemaPushStack(stack, context, schemaPath, instancePath, schema, value) {
  return context.Push() && ErrorSchema(stack, context, schemaPath, instancePath, schema, value) && context.Pop();
}
function ErrorSchema(stack, context, schemaPath, instancePath, schema, value) {
  if (context.AtCapacity())
    return false;
  const current = NextStack(stack, schema);
  const result = IsSchemaBoolean(schema) ? ErrorSchemaBoolean(current, context, schemaPath, instancePath, schema, value) : !!(+(!IsType(schema) || ErrorType(current, context, schemaPath, instancePath, schema, value)) & +(!(IsObject(value) && !IsArray(value)) || !!(+(!IsRequired(schema) || ErrorRequired(current, context, schemaPath, instancePath, schema, value)) & +(!IsAdditionalProperties(schema) || ErrorAdditionalProperties(current, context, schemaPath, instancePath, schema, value)) & +(!IsDependencies(schema) || ErrorDependencies(current, context, schemaPath, instancePath, schema, value)) & +(!IsDependentRequired(schema) || ErrorDependentRequired(current, context, schemaPath, instancePath, schema, value)) & +(!IsDependentSchemas(schema) || ErrorDependentSchemas(current, context, schemaPath, instancePath, schema, value)) & +(!IsPatternProperties(schema) || ErrorPatternProperties(current, context, schemaPath, instancePath, schema, value)) & +(!IsProperties(schema) || ErrorProperties(current, context, schemaPath, instancePath, schema, value)) & +(!IsPropertyNames(schema) || ErrorPropertyNames(current, context, schemaPath, instancePath, schema, value)) & +(!IsMinProperties(schema) || ErrorMinProperties(current, context, schemaPath, instancePath, schema, value)) & +(!IsMaxProperties(schema) || ErrorMaxProperties(current, context, schemaPath, instancePath, schema, value)))) & +(!IsArray(value) || !!(+(!IsAdditionalItems(schema) || ErrorAdditionalItems(current, context, schemaPath, instancePath, schema, value)) & +(!IsContains(schema) || ErrorContains(current, context, schemaPath, instancePath, schema, value)) & +(!IsItems(schema) || ErrorItems(current, context, schemaPath, instancePath, schema, value)) & +(!IsMinContains(schema) || ErrorMinContains(current, context, schemaPath, instancePath, schema, value)) & +(!IsMaxContains(schema) || ErrorMaxContains(current, context, schemaPath, instancePath, schema, value)) & +(!IsMinItems(schema) || ErrorMinItems(current, context, schemaPath, instancePath, schema, value)) & +(!IsMaxItems(schema) || ErrorMaxItems(current, context, schemaPath, instancePath, schema, value)) & +(!IsPrefixItems(schema) || ErrorPrefixItems(current, context, schemaPath, instancePath, schema, value)) & +(!IsUniqueItems(schema) || ErrorUniqueItems(current, context, schemaPath, instancePath, schema, value)))) & +(!IsString(value) || !!(+(!IsMinLength3(schema) || ErrorMinLength(current, context, schemaPath, instancePath, schema, value)) & +(!IsMaxLength3(schema) || ErrorMaxLength(current, context, schemaPath, instancePath, schema, value)) & +(!IsFormat(schema) || ErrorFormat(current, context, schemaPath, instancePath, schema, value)) & +(!IsPattern(schema) || ErrorPattern(current, context, schemaPath, instancePath, schema, value)))) & +(!(IsNumber(value) || IsBigInt(value)) || !!(+(!IsExclusiveMinimum(schema) || ErrorExclusiveMinimum(current, context, schemaPath, instancePath, schema, value)) & +(!IsExclusiveMaximum(schema) || ErrorExclusiveMaximum(current, context, schemaPath, instancePath, schema, value)) & +(!IsMinimum(schema) || ErrorMinimum(current, context, schemaPath, instancePath, schema, value)) & +(!IsMaximum(schema) || ErrorMaximum(current, context, schemaPath, instancePath, schema, value)) & +(!IsMultipleOf2(schema) || ErrorMultipleOf(current, context, schemaPath, instancePath, schema, value)))) & +(!IsRef2(schema) || ErrorRef(current, context, schemaPath, instancePath, schema, value)) & +(!IsRecursiveRef(schema) || ErrorRecursiveRef(current, context, schemaPath, instancePath, schema, value)) & +(!IsDynamicRef(schema) || ErrorDynamicRef(current, context, schemaPath, instancePath, schema, value)) & +(!IsConst(schema) || ErrorConst(current, context, schemaPath, instancePath, schema, value)) & +(!IsEnum2(schema) || ErrorEnum(current, context, schemaPath, instancePath, schema, value)) & +(!IsIf(schema) || ErrorIf(current, context, schemaPath, instancePath, schema, value)) & +(!IsNot(schema) || ErrorNot(current, context, schemaPath, instancePath, schema, value)) & +(!IsAllOf(schema) || ErrorAllOf(current, context, schemaPath, instancePath, schema, value)) & +(!IsAnyOf(schema) || ErrorAnyOf(current, context, schemaPath, instancePath, schema, value)) & +(!IsOneOf(schema) || ErrorOneOf(current, context, schemaPath, instancePath, schema, value)) & +(!IsUnevaluatedItems(schema) || (!IsArray(value) || ErrorUnevaluatedItems(current, context, schemaPath, instancePath, schema, value))) & +(!IsUnevaluatedProperties(schema) || (!IsObject(value) || ErrorUnevaluatedProperties(current, context, schemaPath, instancePath, schema, value)))) && (!IsRefine2(schema) || ErrorRefine(current, context, schemaPath, instancePath, schema, value));
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/engine/_functions.mjs
var names = new Map;
var funcs = new Map;
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/intern/intern.mjs
var registry = new Map;
var resolved = new Map;
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/errors.mjs
function Errors(...args) {
  const [context, schema, value] = Match(args, {
    3: (context, schema, value) => [context, schema, value],
    2: (schema, value) => [{}, schema, value]
  });
  const stack = Stack(context, schema);
  const errorContext = new ErrorContext;
  const result = ErrorSchema(stack, errorContext, "#", "", schema, value);
  const errors = errorContext.GetErrors();
  const locale = Get2();
  const localized = errors.map((error) => ({ ...error, message: locale(error) }));
  return [result, localized];
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/settings/internal.mjs
var TempMaxErrors = 0;
function EnableParseErrors() {
  const settings = Get();
  TempMaxErrors = settings.maxErrors;
  settings.maxErrors = settings.maxParseErrors;
}
function DisableParseErrors() {
  const settings = Get();
  settings.maxErrors = TempMaxErrors;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/schema/check.mjs
function Check(...args) {
  const [context, schema, value] = Match(args, {
    3: (context, schema, value) => [context, schema, value],
    2: (schema, value) => [{}, schema, value]
  });
  const stack = Stack(context, schema);
  const checkContext = new CheckContext;
  return CheckSchema(stack, checkContext, schema, value);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/check/check.mjs
function Check2(...args) {
  const [context, type, value] = Match(args, {
    3: (context, type, value) => [context, type, value],
    2: (type, value) => [{}, type, value]
  });
  return Check(context, type, value);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/errors/errors.mjs
function Errors2(...args) {
  const [context, type, value] = Match(args, {
    3: (context, type, value) => [context, type, value],
    2: (type, value) => [{}, type, value]
  });
  const [_, errors] = Errors(context, type, value);
  return errors;
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/assert/assert.mjs
class AssertError extends Error {
  constructor(source, value, errors) {
    super(source);
    Object.defineProperty(this, "cause", {
      value: { source, errors, value },
      writable: false,
      configurable: false,
      enumerable: false
    });
  }
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_array.mjs
function FromArray5(context, type, value) {
  if (!IsArray(value))
    return value;
  return value.map((value) => FromType19(context, type.items, value));
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_cyclic.mjs
function FromCyclic6(context, type, value) {
  return FromType19({ ...context, ...type.$defs }, Ref(type.$ref), value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_intersect.mjs
function EvaluateIntersection(context, type) {
  const additionalProperties = HasPropertyKey(type, "unevaluatedProperties") ? { additionalProperties: type.unevaluatedProperties } : {};
  const instantiated = Instantiate(context, type);
  const evaluated = Evaluate(instantiated);
  return IsObject2(evaluated) ? With(evaluated, additionalProperties) : evaluated;
}
function FromIntersect6(context, type, value) {
  const evaluated = EvaluateIntersection(context, type);
  return FromType19(context, evaluated, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/additional.mjs
function GetAdditionalProperties(type) {
  const additionalProperties = HasPropertyKey(type, "additionalProperties") ? type.additionalProperties : undefined;
  return additionalProperties;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_object.mjs
function FromObject9(context, type, value) {
  if (!IsObject(value) || IsArray(value))
    return value;
  const additionalProperties = GetAdditionalProperties(type);
  for (const key of Keys(value)) {
    if (HasPropertyKey(type.properties, key) && IsSchema(type.properties[key])) {
      value[key] = FromType19(context, type.properties[key], value[key]);
      continue;
    }
    const unknownCheck = IsBoolean(additionalProperties) && IsEqual(additionalProperties, true) || IsSchema(additionalProperties) && Check2(context, additionalProperties, value[key]);
    if (unknownCheck) {
      value[key] = FromType19(context, additionalProperties, value[key]);
      continue;
    }
    delete value[key];
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_record.mjs
function FromRecord3(context, type, value) {
  if (!IsObject(value))
    return value;
  const additionalProperties = GetAdditionalProperties(type);
  const [recordPattern, recordValue] = [new RegExp(RecordPattern(type)), RecordValue(type)];
  for (const key of Keys(value)) {
    if (recordPattern.test(key)) {
      value[key] = FromType19(context, recordValue, value[key]);
      continue;
    }
    const unknownCheck = IsBoolean(additionalProperties) && IsEqual(additionalProperties, true) || IsSchema(additionalProperties) && Check2(context, additionalProperties, value[key]);
    if (unknownCheck) {
      value[key] = FromType19(context, additionalProperties, value[key]);
      continue;
    }
    delete value[key];
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_ref.mjs
function FromRef5(context, type, value) {
  return HasPropertyKey(context, type.$ref) ? FromType19(context, context[type.$ref], value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_tuple.mjs
function FromTuple5(context, schema, value) {
  if (!IsArray(value))
    return value;
  const length = Math.min(value.length, schema.items.length);
  for (let index = 0;index < length; index++) {
    value[index] = FromType19(context, schema.items[index], value[index]);
  }
  return IsGreaterThan(value.length, length) ? value.slice(0, length) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/system/memory/deep.mjs
function FromClassInstance(value) {
  return value;
}
function IsSchemaObject2(value) {
  return HasPropertyKey(value, "~kind") || HasPropertyKey(value, "~unsafe");
}
function FromSchemaObject(value) {
  const result = {};
  for (const key of Keys(value)) {
    if (IsUnsafePropertyKey(key))
      continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    descriptor.value = FromValue2(descriptor.value);
    if (IsEqual(descriptor.enumerable, true)) {
      result[key] = descriptor.value;
    } else {
      Object.defineProperty(result, key, descriptor);
    }
  }
  return result;
}
function FromPlainObject(value) {
  const result = {};
  for (const key of Keys(value)) {
    if (IsUnsafePropertyKey(key))
      continue;
    result[key] = FromValue2(value[key]);
  }
  for (const key of Symbols(value)) {
    result[key] = FromValue2(value[key]);
  }
  return result;
}
function FromObject10(value) {
  return IsClassInstance(value) ? FromClassInstance(value) : IsSchemaObject2(value) ? FromSchemaObject(value) : FromPlainObject(value);
}
function FromArray6(value) {
  return value.map((element) => FromValue2(element));
}
function FromTypedArray(value) {
  return value.slice();
}
function FromRegExp2(value) {
  return new RegExp(value.source, value.flags);
}
function FromMap(value) {
  return new Map(FromValue2([...value.entries()]));
}
function FromSet(value) {
  return new Set(FromValue2([...value.values()]));
}
function FromValue2(value) {
  return IsTypeArray(value) ? FromTypedArray(value) : IsRegExp(value) ? FromRegExp2(value) : IsMap(value) ? FromMap(value) : IsSet(value) ? FromSet(value) : IsArray(value) ? FromArray6(value) : IsObject(value) ? FromObject10(value) : value;
}
function Deep(value) {
  return FromValue2(value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clone/clone.mjs
function Clone(value) {
  return Deep(value);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_union.mjs
function FromUnion9(context, type, value) {
  for (const schema of type.anyOf) {
    const clean = FromType19(context, schema, Clone(value));
    if (Check2(context, schema, clean))
      return clean;
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/from_type.mjs
function FromType19(context, type, value) {
  return IsArray2(type) ? FromArray5(context, type, value) : IsCyclic(type) ? FromCyclic6(context, type, value) : IsIntersect(type) ? FromIntersect6(context, type, value) : IsObject2(type) ? FromObject9(context, type, value) : IsRecord(type) ? FromRecord3(context, type, value) : IsRef(type) ? FromRef5(context, type, value) : IsTuple(type) ? FromTuple5(context, type, value) : IsUnion(type) ? FromUnion9(context, type, value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/shared/union_priority_sort.mjs
function Modifiers(type, next) {
  return Assign(type, next);
}
function FromProperties4(properties) {
  const result = {};
  for (const key of Keys(properties))
    result[key] = FromType20(properties[key]);
  return result;
}
function FromRecordKey(type) {
  return String2({ pattern: RecordPattern(type) });
}
function FromPriorityTypes(types) {
  return FromTypes6(Priority(types));
}
function FromTypes6(types) {
  return types.map((type) => FromType20(type));
}
function FromType20(type) {
  const next = IsArray2(type) ? _Array_(FromType20(type.items), ArrayOptions(type)) : IsIntersect(type) ? Intersect(FromTypes6(type.allOf)) : IsUnion(type) ? Union(FromPriorityTypes(type.anyOf)) : IsObject2(type) ? _Object_(FromProperties4(type.properties)) : IsRecord(type) ? Record(FromRecordKey(type), FromType20(RecordValue(type))) : IsTuple(type) ? Tuple(FromTypes6(type.items)) : type;
  return Modifiers(type, next);
}
function UnionPrioritySort(type) {
  const result = FromType20(type);
  return result;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/clean/clean.mjs
function Clean(...args) {
  const [context, type, value] = Match(args, {
    3: (context, type, value) => [context, type, value],
    2: (type, value) => [{}, type, value]
  });
  const sorted = Get().unionPrioritySort ? UnionPrioritySort(type) : type;
  return FromType19(context, sorted, value);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_result.mjs
function IsOk(value) {
  return IsObject(value) && HasPropertyKey(value, "value");
}
function Ok(value) {
  return { value };
}
function Fail() {
  return;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_array.mjs
function TryArray(value) {
  return IsArray(value) ? Ok(value) : Ok([value]);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_bigint.mjs
function FromBoolean2(value) {
  return IsEqual(value, true) ? Ok(BigInt(1)) : Ok(BigInt(0));
}
var bigintPattern = /^-?(0|[1-9]\d*)n$/;
var decimalPattern = /^-?(0|[1-9]\d*)\.\d+$/;
var integerPattern = /^-?(0|[1-9]\d*)$/;
function IsStringBigIntLike(value) {
  return bigintPattern.test(value);
}
function IsStringDecimalLike(value) {
  return decimalPattern.test(value);
}
function IsStringIntegerLike(value) {
  return integerPattern.test(value);
}
function FromString2(value) {
  const lowercase = value.toLowerCase();
  return IsStringBigIntLike(value) ? Ok(BigInt(value.slice(0, value.length - 1))) : IsStringDecimalLike(value) ? Ok(BigInt(value.split(".")[0])) : IsStringIntegerLike(value) ? Ok(BigInt(value)) : IsEqual(lowercase, "false") ? Ok(BigInt(0)) : IsEqual(lowercase, "true") ? Ok(BigInt(1)) : Fail();
}
function TryBigInt(value) {
  return IsBigInt(value) ? Ok(value) : IsBoolean(value) ? FromBoolean2(value) : IsNumber(value) ? Ok(BigInt(Math.trunc(value))) : IsNull(value) ? Ok(BigInt(0)) : IsString(value) ? FromString2(value) : IsUndefined(value) ? Ok(BigInt(0)) : Fail();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_boolean.mjs
function FromBigInt2(value) {
  return IsEqual(value, BigInt(0)) ? Ok(false) : IsEqual(value, BigInt(1)) ? Ok(true) : Fail();
}
function FromNumber2(value) {
  return IsEqual(value, 0) ? Ok(false) : IsEqual(value, 1) ? Ok(true) : Fail();
}
function FromString3(value) {
  return IsEqual(value.toLowerCase(), "false") ? Ok(false) : IsEqual(value.toLowerCase(), "true") ? Ok(true) : IsEqual(value, "0") ? Ok(false) : IsEqual(value, "1") ? Ok(true) : Fail();
}
function TryBoolean(value) {
  return IsBigInt(value) ? FromBigInt2(value) : IsBoolean(value) ? Ok(value) : IsNumber(value) ? FromNumber2(value) : IsNull(value) ? Ok(false) : IsString(value) ? FromString3(value) : IsUndefined(value) ? Ok(false) : Fail();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_null.mjs
function FromBigInt3(value) {
  return IsEqual(value, BigInt(0)) ? Ok(null) : Fail();
}
function FromBoolean3(value) {
  return IsEqual(value, false) ? Ok(null) : Fail();
}
function FromNumber3(value) {
  return IsEqual(value, 0) ? Ok(null) : Fail();
}
function FromString4(value) {
  const lowercase = value.toLowerCase();
  const predicate = IsEqual(lowercase, "undefined") || IsEqual(lowercase, "null") || IsEqual(value, "") || IsEqual(value, "0");
  return predicate ? Ok(null) : Fail();
}
function TryNull(value) {
  return IsBigInt(value) ? FromBigInt3(value) : IsBoolean(value) ? FromBoolean3(value) : IsNumber(value) ? FromNumber3(value) : IsNull(value) ? Ok(null) : IsString(value) ? FromString4(value) : IsUndefined(value) ? Ok(null) : Fail();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_number.mjs
var maxBigInt = BigInt(Number.MAX_SAFE_INTEGER);
var minBigInt = BigInt(Number.MIN_SAFE_INTEGER);
function FromBigInt4(value) {
  return value <= maxBigInt && value >= minBigInt ? Ok(Number(value)) : Fail();
}
function FromBoolean4(value) {
  return Ok(value ? 1 : 0);
}
function FromString5(value) {
  const coerced = +value;
  if (IsNumber(coerced))
    return Ok(coerced);
  const lowercase = value.toLowerCase();
  if (IsEqual(lowercase, "false"))
    return Ok(0);
  if (IsEqual(lowercase, "true"))
    return Ok(1);
  const result = TryBigInt(value);
  if (IsOk(result))
    return result.value <= maxBigInt && result.value >= minBigInt ? Ok(Number(result.value)) : Fail();
  return Fail();
}
function TryNumber(value) {
  return IsBigInt(value) ? FromBigInt4(value) : IsBoolean(value) ? FromBoolean4(value) : IsNumber(value) ? Ok(value) : IsNull(value) ? Ok(0) : IsString(value) ? FromString5(value) : IsUndefined(value) ? Ok(0) : Fail();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_string.mjs
function TryString(value) {
  return IsBigInt(value) ? Ok(value.toString()) : IsBoolean(value) ? Ok(value.toString()) : IsNumber(value) ? Ok(value.toString()) : IsNull(value) ? Ok("null") : IsString(value) ? Ok(value) : IsUndefined(value) ? Ok("") : Fail();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/try/try_undefined.mjs
function FromBigInt5(value) {
  return IsEqual(value, BigInt(0)) ? Ok(undefined) : Fail();
}
function FromBoolean5(value) {
  return IsEqual(value, false) ? Ok(undefined) : Fail();
}
function FromNumber4(value) {
  return IsEqual(value, 0) ? Ok(undefined) : Fail();
}
function FromString6(value) {
  const lowercase = value.toLowerCase();
  const predicate = IsEqual(lowercase, "undefined") || IsEqual(lowercase, "null") || IsEqual(value, "") || IsEqual(value, "0");
  return predicate ? Ok(undefined) : Fail();
}
function TryUndefined(value) {
  return IsBigInt(value) ? FromBigInt5(value) : IsBoolean(value) ? FromBoolean5(value) : IsNumber(value) ? FromNumber4(value) : IsNull(value) ? Ok(undefined) : IsString(value) ? FromString6(value) : IsUndefined(value) ? Ok(value) : Fail();
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_array.mjs
function FromArray7(context, type, value) {
  const result = TryArray(value);
  return result.value.map((value) => FromType21(context, type.items, value));
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_bigint.mjs
function FromBigInt6(_context, _type, value) {
  const result = TryBigInt(value);
  return IsOk(result) ? result.value : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_boolean.mjs
function FromBoolean6(_context, _type, value) {
  const result = TryBoolean(value);
  return IsOk(result) ? result.value : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_cyclic.mjs
function FromCyclic7(context, type, value) {
  return FromType21({ ...context, ...type.$defs }, Ref(type.$ref), value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_enum.mjs
function FromEnum3(context, type, value) {
  return FromType21(context, Evaluate(type), value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_integer.mjs
function FromInteger(_context, _type, value) {
  const result = TryNumber(value);
  return IsOk(result) ? Math.trunc(result.value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_intersect.mjs
function FromIntersect7(context, type, value) {
  const instantiated = Instantiate(context, type);
  const evaluated = Evaluate(instantiated);
  return FromType21(context, evaluated, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_literal.mjs
function FromLiteralBigInt(_context, type, value) {
  const result = TryBigInt(value);
  return IsOk(result) && IsEqual(type.const, result.value) ? result.value : value;
}
function FromLiteralBoolean(_context, type, value) {
  const result = TryBoolean(value);
  return IsOk(result) && IsEqual(type.const, result.value) ? result.value : value;
}
function FromLiteralNumber(_context, type, value) {
  const result = TryNumber(value);
  return IsOk(result) && IsEqual(type.const, result.value) ? result.value : value;
}
function FromLiteralString(_context, type, value) {
  const result = TryString(value);
  return IsOk(result) && IsEqual(type.const, result.value) ? result.value : value;
}
function FromLiteral6(context, type, value) {
  if (IsEqual(type.const, value))
    return value;
  return IsLiteralBigInt(type) ? FromLiteralBigInt(context, type, value) : IsLiteralBoolean(type) ? FromLiteralBoolean(context, type, value) : IsLiteralNumber(type) ? FromLiteralNumber(context, type, value) : IsLiteralString(type) ? FromLiteralString(context, type, value) : Unreachable();
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_null.mjs
function FromNull2(_context, _type, value) {
  const result = TryNull(value);
  return IsOk(result) ? result.value : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_number.mjs
function FromNumber5(_context, _type, value) {
  const result = TryNumber(value);
  return IsOk(result) ? result.value : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_additional.mjs
function FromAdditionalProperties(context, entries, additionalProperties, value) {
  const keys = Keys(value);
  for (const [regexp, _] of entries) {
    for (const key of keys) {
      if (!regexp.test(key)) {
        value[key] = FromType21(context, additionalProperties, value[key]);
      }
    }
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/shared/optional_undefined.mjs
function IsOptionalUndefined(property, key, value) {
  return IsOptional(property) && IsUndefined(value[key]);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_object.mjs
function FromProperties5(context, type, value) {
  const entries = EntriesRegExp(type.properties);
  const keys = Keys(value);
  for (const [regexp, property] of entries) {
    for (const key of keys) {
      if (!regexp.test(key) || IsOptionalUndefined(property, key, value))
        continue;
      value[key] = FromType21(context, property, value[key]);
    }
  }
  return HasPropertyKey(type, "additionalProperties") && IsObject(type.additionalProperties) ? FromAdditionalProperties(context, entries, type.additionalProperties, value) : value;
}
function FromObject11(context, type, value) {
  return IsObjectNotArray(value) ? FromProperties5(context, type, value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_record.mjs
function FromPatternProperties(context, type, value) {
  const entries = EntriesRegExp(type.patternProperties);
  const keys = Keys(value);
  for (const [regexp, schema] of entries) {
    for (const key of keys) {
      if (regexp.test(key)) {
        value[key] = FromType21(context, schema, value[key]);
      }
    }
  }
  return HasPropertyKey(type, "additionalProperties") && IsObject(type.additionalProperties) ? FromAdditionalProperties(context, entries, type.additionalProperties, value) : value;
}
function FromRecord4(context, type, value) {
  return IsObjectNotArray(value) ? FromPatternProperties(context, type, value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_ref.mjs
function FromRef6(context, type, value) {
  return HasPropertyKey(context, type.$ref) ? FromType21(context, context[type.$ref], value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_string.mjs
function FromString7(_context, _type, value) {
  const result = TryString(value);
  return IsOk(result) ? result.value : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_template_literal.mjs
function FromTemplateLiteral4(context, type, value) {
  return FromType21(context, Evaluate(type), value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_tuple.mjs
function FromTuple6(context, type, value) {
  if (!IsArray(value))
    return value;
  for (let index = 0;index < Math.min(type.items.length, value.length); index++) {
    value[index] = FromType21(context, type.items[index], value[index]);
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_undefined.mjs
function FromUndefined2(_context, _type, value) {
  const result = TryUndefined(value);
  return IsOk(result) ? result.value : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_union.mjs
function FromUnion10(context, type, value) {
  const matched = type.anyOf.some((type) => Check2(context, type, value));
  if (matched)
    return value;
  const candidates = type.anyOf.map((type) => FromType21(context, type, Clone(value)));
  const selected = candidates.find((value) => Check2(context, type, value));
  return IsUndefined(selected) ? value : selected;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_void.mjs
function FromVoid(_context, _type, value) {
  const result = TryUndefined(value);
  return IsOk(result) ? undefined : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/from_type.mjs
function FromType21(context, type, value) {
  return IsArray2(type) ? FromArray7(context, type, value) : IsBigInt2(type) ? FromBigInt6(context, type, value) : IsBoolean3(type) ? FromBoolean6(context, type, value) : IsCyclic(type) ? FromCyclic7(context, type, value) : IsEnum(type) ? FromEnum3(context, type, value) : IsInteger2(type) ? FromInteger(context, type, value) : IsIntersect(type) ? FromIntersect7(context, type, value) : IsLiteral(type) ? FromLiteral6(context, type, value) : IsNull2(type) ? FromNull2(context, type, value) : IsNumber3(type) ? FromNumber5(context, type, value) : IsObject2(type) ? FromObject11(context, type, value) : IsRecord(type) ? FromRecord4(context, type, value) : IsRef(type) ? FromRef6(context, type, value) : IsString3(type) ? FromString7(context, type, value) : IsTemplateLiteral(type) ? FromTemplateLiteral4(context, type, value) : IsTuple(type) ? FromTuple6(context, type, value) : IsUndefined2(type) ? FromUndefined2(context, type, value) : IsUnion(type) ? FromUnion10(context, type, value) : IsVoid(type) ? FromVoid(context, type, value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/convert/convert.mjs
function Convert(...args) {
  const [context, type, value] = Match(args, {
    3: (context, type, value) => [context, type, value],
    2: (type, value) => [{}, type, value]
  });
  return FromType21(context, type, value);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_array.mjs
function FromArray8(context, type, value) {
  if (!IsArray(value))
    return value;
  for (let i = 0;i < value.length; i++) {
    value[i] = FromType22(context, type.items, value[i]);
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_cyclic.mjs
function FromCyclic8(context, type, value) {
  return FromType22({ ...context, ...type.$defs }, Ref(type.$ref), value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_default.mjs
function FromDefault(type, value) {
  if (!IsUndefined(value))
    return value;
  return IsFunction(type.default) ? type.default() : Clone(type.default);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_intersect.mjs
function FromIntersect8(context, type, value) {
  const instantiated = Instantiate(context, type);
  const evaluated = Evaluate(instantiated);
  return FromType22(context, evaluated, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_object.mjs
function FromObject12(context, type, value) {
  if (!IsObject(value))
    return value;
  const knownPropertyKeys = Keys(type.properties);
  for (const key of knownPropertyKeys) {
    const propertyValue = FromType22(context, type.properties[key], value[key]);
    const isUnassignableUndefined = IsUndefined(propertyValue) && (IsOptional(type.properties[key]) || !HasPropertyKey(type.properties[key], "default"));
    if (isUnassignableUndefined)
      continue;
    value[key] = propertyValue;
  }
  if (!IsAdditionalProperties(type) || IsBoolean(type.additionalProperties))
    return value;
  for (const key of Keys(value)) {
    if (knownPropertyKeys.includes(key))
      continue;
    value[key] = FromType22(context, type.additionalProperties, value[key]);
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_record.mjs
function FromRecord5(context, type, value) {
  if (!IsObject(value))
    return value;
  const [recordKey, recordValue] = [new RegExp(RecordPattern(type)), RecordValue(type)];
  for (const key of Keys(value)) {
    if (!(recordKey.test(key) && IsDefault(recordValue)))
      continue;
    value[key] = FromType22(context, recordValue, value[key]);
  }
  if (!IsAdditionalProperties(type))
    return value;
  for (const key of Keys(value)) {
    if (recordKey.test(key))
      continue;
    value[key] = FromType22(context, type.additionalProperties, value[key]);
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_ref.mjs
function FromRef7(context, type, value) {
  return HasPropertyKey(context, type.$ref) ? FromType22(context, context[type.$ref], value) : value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_tuple.mjs
function FromTuple7(context, schema, value) {
  if (!IsArray(value))
    return value;
  const [items, max] = [schema.items, Math.max(schema.items.length, value.length)];
  for (let i = 0;i < max; i++) {
    if (i < items.length)
      value[i] = FromType22(context, items[i], value[i]);
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_union.mjs
function FromUnion11(context, schema, value) {
  for (const inner of schema.anyOf) {
    const result = FromType22(context, inner, Clone(value));
    if (Check2(context, inner, result)) {
      return result;
    }
  }
  return value;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/from_type.mjs
function FromType22(context, type, value) {
  const defaulted = IsDefault(type) ? FromDefault(type, value) : value;
  return IsArray2(type) ? FromArray8(context, type, defaulted) : IsCyclic(type) ? FromCyclic8(context, type, defaulted) : IsIntersect(type) ? FromIntersect8(context, type, defaulted) : IsObject2(type) ? FromObject12(context, type, defaulted) : IsRecord(type) ? FromRecord5(context, type, defaulted) : IsRef(type) ? FromRef7(context, type, defaulted) : IsTuple(type) ? FromTuple7(context, type, defaulted) : IsUnion(type) ? FromUnion11(context, type, defaulted) : defaulted;
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/default/default.mjs
function Default(...args) {
  const [context, type, value] = Match(args, {
    3: (context, type, value) => [context, type, value],
    2: (type, value) => [{}, type, value]
  });
  return FromType22(context, type, value);
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/pipeline/pipeline.mjs
function Pipeline(pipeline) {
  return (...args) => {
    const [context, type, value] = Match(args, {
      3: (context, type, value) => [context, type, value],
      2: (type, value) => [{}, type, value]
    });
    return pipeline.reduce((result, func) => func(context, type, result), value);
  };
}
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/callback.mjs
function Decode3(_context, type, value) {
  return type["~codec"].decode(value);
}
function Encode3(_context, type, value) {
  return type["~codec"].encode(value);
}
function Callback(direction, context, type, value) {
  if (!IsCodec(type))
    return value;
  return IsEqual(direction, "Decode") ? Decode3(context, type, value) : Encode3(context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_array.mjs
function Decode4(direction, context, type, value) {
  if (!IsArray(value))
    return value;
  for (let i = 0;i < value.length; i++) {
    value[i] = FromType23(direction, context, type.items, value[i]);
  }
  return Callback(direction, context, type, value);
}
function Encode4(direction, context, type, value) {
  const exterior = Callback(direction, context, type, value);
  if (!IsArray(exterior))
    return exterior;
  for (let i = 0;i < exterior.length; i++) {
    exterior[i] = FromType23(direction, context, type.items, exterior[i]);
  }
  return exterior;
}
function FromArray9(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Decode4(direction, context, type, value) : Encode4(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_cyclic.mjs
function FromCyclic9(direction, context, type, value) {
  value = FromType23(direction, { ...context, ...type.$defs }, Ref(type.$ref), value);
  return Callback(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_intersect.mjs
function MergeInteriors(interiors) {
  return interiors.reduce((results, interior) => ({ ...results, ...interior }), {});
}
function NonMatchingInterior(value, interiors) {
  for (const interior of interiors)
    if (!IsDeepEqual(value, interior))
      return interior;
  return value;
}
function Decode5(direction, context, type, value) {
  if (IsEqual(type.allOf.length, 0))
    return Callback(direction, context, type, value);
  const interiors = type.allOf.map((schema) => FromType23(direction, context, schema, Clean(schema, Clone(value))));
  const structural = interiors.every((result) => IsObject(result));
  const exterior = structural ? MergeInteriors(interiors) : NonMatchingInterior(value, interiors);
  return Callback(direction, context, type, exterior);
}
function Encode5(direction, context, type, value) {
  if (IsEqual(type.allOf.length, 0))
    return Callback(direction, context, type, value);
  const exterior = Callback(direction, context, type, value);
  const interiors = type.allOf.map((schema) => FromType23(direction, context, schema, Clean(schema, Clone(exterior))));
  const structural = interiors.every((result) => IsObject(result));
  if (structural)
    return MergeInteriors(interiors);
  return NonMatchingInterior(exterior, interiors);
}
function FromIntersect9(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Decode5(direction, context, type, value) : Encode5(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_object.mjs
function Decode6(direction, context, type, value) {
  if (!IsObjectNotArray(value))
    return value;
  for (const key of Keys(type.properties)) {
    if (!HasPropertyKey(value, key) || IsOptionalUndefined(type.properties[key], key, value))
      continue;
    value[key] = FromType23(direction, context, type.properties[key], value[key]);
  }
  return Callback(direction, context, type, value);
}
function Encode6(direction, context, type, value) {
  const exterior = Callback(direction, context, type, value);
  if (!IsObjectNotArray(exterior))
    return exterior;
  for (const key of Keys(type.properties)) {
    if (!HasPropertyKey(exterior, key) || IsOptionalUndefined(type.properties[key], key, exterior))
      continue;
    exterior[key] = FromType23(direction, context, type.properties[key], exterior[key]);
  }
  return exterior;
}
function FromObject13(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Decode6(direction, context, type, value) : Encode6(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_record.mjs
function Decode7(direction, context, type, value) {
  if (!IsObjectNotArray(value))
    return value;
  const regexp = new RegExp(RecordPattern(type));
  for (const key of Keys(value)) {
    if (!regexp.test(key))
      continue;
    value[key] = FromType23(direction, context, RecordValue(type), value[key]);
  }
  return Callback(direction, context, type, value);
}
function Encode7(direction, context, type, value) {
  const exterior = Callback(direction, context, type, value);
  if (!IsObjectNotArray(exterior))
    return exterior;
  const regexp = new RegExp(RecordPattern(type));
  for (const key of Keys(exterior)) {
    if (!regexp.test(key))
      continue;
    exterior[key] = FromType23(direction, context, RecordValue(type), exterior[key]);
  }
  return exterior;
}
function FromRecord6(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Decode7(direction, context, type, value) : Encode7(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_ref.mjs
function ResolveRef(direction, context, type, value) {
  return HasPropertyKey(context, type.$ref) ? FromType23(direction, context, context[type.$ref], value) : value;
}
function FromRef8(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Callback(direction, context, type, ResolveRef(direction, context, type, value)) : ResolveRef(direction, context, type, Callback(direction, context, type, value));
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_tuple.mjs
function Decode8(direction, context, type, value) {
  if (!IsArray(value))
    return value;
  for (let i = 0;i < Math.min(type.items.length, value.length); i++) {
    value[i] = FromType23(direction, context, type.items[i], value[i]);
  }
  return Callback(direction, context, type, value);
}
function Encode8(direction, context, type, value) {
  const exterior = Callback(direction, context, type, value);
  if (!IsArray(exterior))
    return value;
  for (let i = 0;i < Math.min(type.items.length, exterior.length); i++) {
    exterior[i] = FromType23(direction, context, type.items[i], exterior[i]);
  }
  return exterior;
}
function FromTuple8(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Decode8(direction, context, type, value) : Encode8(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_union.mjs
function Decode9(direction, context, type, value) {
  for (const schema of type.anyOf) {
    if (!Check2(context, schema, value))
      continue;
    const variant = FromType23(direction, context, schema, value);
    return Callback(direction, context, type, variant);
  }
  return value;
}
function Encode9(direction, context, type, value) {
  const exterior = Callback(direction, context, type, value);
  for (const schema of type.anyOf) {
    const variant = FromType23(direction, context, schema, Clone(exterior));
    if (!Check2(context, schema, variant))
      continue;
    return variant;
  }
  return exterior;
}
function FromUnion12(direction, context, type, value) {
  return IsEqual(direction, "Decode") ? Decode9(direction, context, type, value) : Encode9(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/from_type.mjs
function FromType23(direction, context, type, value) {
  return IsArray2(type) ? FromArray9(direction, context, type, value) : IsCyclic(type) ? FromCyclic9(direction, context, type, value) : IsIntersect(type) ? FromIntersect9(direction, context, type, value) : IsObject2(type) ? FromObject13(direction, context, type, value) : IsRecord(type) ? FromRecord6(direction, context, type, value) : IsRef(type) ? FromRef8(direction, context, type, value) : IsTuple(type) ? FromTuple8(direction, context, type, value) : IsUnion(type) ? FromUnion12(direction, context, type, value) : Callback(direction, context, type, value);
}

// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/decode.mjs
class DecodeError extends AssertError {
  constructor(value, errors) {
    super("Decode", value, errors);
  }
}
function Assert(context, type, value) {
  if (!Check2(context, type, value))
    throw new DecodeError(value, Errors2(context, type, value));
  return value;
}
function DecodeUnsafe(context, type, value) {
  const sorted = Get().unionPrioritySort ? UnionPrioritySort(type) : type;
  return FromType23("Decode", context, sorted, value);
}
var Decoder = Pipeline([
  (_context, _type, value) => Clone(value),
  (context, type, value) => Default(context, type, value),
  (context, type, value) => Convert(context, type, value),
  (context, type, value) => Clean(context, type, value),
  (context, type, value) => Assert(context, type, value),
  (context, type, value) => DecodeUnsafe(context, type, value)
]);
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/encode.mjs
class EncodeError extends AssertError {
  constructor(value, errors) {
    super("Encode", value, errors);
  }
}
function Assert2(context, type, value) {
  if (!Check2(context, type, value))
    throw new EncodeError(value, Errors2(context, type, value));
  return value;
}
function EncodeUnsafe(context, type, value) {
  const sorted = Get().unionPrioritySort ? UnionPrioritySort(type) : type;
  return FromType23("Encode", context, sorted, value);
}
var Encoder = Pipeline([
  (_context, _type, value) => Clone(value),
  (context, type, value) => EncodeUnsafe(context, type, value),
  (context, type, value) => Default(context, type, value),
  (context, type, value) => Convert(context, type, value),
  (context, type, value) => Clean(context, type, value),
  (context, type, value) => Assert2(context, type, value)
]);
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/codec/has.mjs
var visited = new Set;
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/parse/parse.mjs
class ParseError extends AssertError {
  constructor(value, errors) {
    super("Parse", value, errors);
  }
}
function Assert3(context, type, value) {
  EnableParseErrors();
  const errors = Errors2(context, type, value);
  DisableParseErrors();
  if (!Check2(context, type, value))
    throw new ParseError(value, errors);
  return value;
}
var Parser = Pipeline([
  (_context, _type, value) => Clone(value),
  (context, type, value) => Default(context, type, value),
  (context, type, value) => Convert(context, type, value),
  (context, type, value) => Clean(context, type, value),
  (context, type, value) => Assert3(context, type, value)
]);
// node_modules/.bun/typebox@1.4.7/node_modules/typebox/build/value/delta/edit.mjs
var Insert2 = _Object_({
  type: Literal("insert"),
  path: String2(),
  value: Unknown()
});
var Update2 = Object({
  type: Literal("update"),
  path: String2(),
  value: Unknown()
});
var Delete = _Object_({
  type: Literal("delete"),
  path: String2()
});
var Edit = Union([Insert2, Update2, Delete]);
// packages/core/src/schema/issues.ts
function fail(path, message) {
  return { ok: false, issues: [{ path, message }] };
}
function schemaIssues(schema, value) {
  if (Check2(schema, value))
    return [];
  const errors = Errors2(schema, value);
  const anyOfPaths = new Set(errors.filter((e) => e.keyword === "anyOf").map((e) => e.instancePath));
  const seen = new Set;
  const issues = [];
  for (const error of errors) {
    if (error.keyword === "boolean")
      continue;
    if (error.keyword !== "anyOf" && anyOfPaths.has(error.instancePath))
      continue;
    const message = error.keyword === "anyOf" ? "matches none of the allowed forms" : error.message;
    const key = `${error.instancePath}
${message}`;
    if (seen.has(key))
      continue;
    seen.add(key);
    issues.push({ path: error.instancePath, message });
  }
  return issues.length > 0 ? issues : [{ path: "", message: "does not match the schema" }];
}
function pointer3(...keys) {
  return keys.map((key) => `/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`).join("");
}
function repeatIssues(items, key, path, message) {
  const seen = new Set;
  const issues = [];
  items.forEach((item, index) => {
    const k = key(item);
    if (seen.has(k))
      issues.push({ path: path(index), message });
    seen.add(k);
  });
  return issues;
}

// packages/core/src/schema/rules.ts
function publishingIssues(settings, paths) {
  const same = (value) => value;
  const named = new Set(settings.namedRepos);
  const issues = [
    ...repeatIssues(settings.sources, same, paths.source, "repeats another source"),
    ...repeatIssues(settings.anonymousRows, (row) => row.id, paths.anonymousRow, "lists this repo twice"),
    ...repeatIssues(settings.anonymousRows, (row) => String(row.number), paths.anonymousNumber, "repeats another anonymous row's number"),
    ...repeatIssues(settings.namedRepos, same, paths.namedRepo, "lists this repo twice"),
    ...repeatIssues(settings.namedOwners, (o) => o.toLowerCase(), paths.namedOwner, "lists this owner twice")
  ];
  settings.anonymousRows.forEach(({ id }, index) => {
    if (named.has(id)) {
      issues.push({
        path: paths.anonymousRow(index),
        message: "is also a named repo; a repo is either named or anonymous"
      });
    }
  });
  return issues;
}
function repoKey(ref) {
  return ref.includes("/") ? ref.toLowerCase() : ref;
}
function isTimeZone(zone) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch (error) {
    if (error instanceof RangeError)
      return false;
    throw error;
  }
}
function isCalendarDate(date) {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined)
    return false;
  const parsed = new Date(0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}
function calendarIssues(rows, table) {
  const issues = [];
  rows.forEach((row, index) => {
    if (!isCalendarDate(row.date))
      issues.push({ path: pointer3(table, index, "date"), message: "is not a real date" });
  });
  return issues;
}

// packages/core/src/dates/day.ts
var ISO_DATE = new RegExp(ISO_DATE_PATTERN);
function dayFormatter(timezone) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  return (isoDate) => {
    const instant = new Date(isoDate);
    if (Number.isNaN(instant.getTime()))
      return;
    const parts = format.formatToParts(instant);
    const part = (type) => parts.find((p) => p.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  };
}
function hourFormatter(timezone) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" });
  return (isoDate) => {
    const instant = new Date(isoDate);
    if (Number.isNaN(instant.getTime()))
      return;
    const hour = Number(format.formatToParts(instant).find((p) => p.type === "hour")?.value);
    return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : undefined;
  };
}
function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}
function weekdayOf(date) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

// packages/core/src/bins.ts
function binOf(lows, value) {
  let bin;
  lows.forEach((low, index) => {
    if (value >= low)
      bin = index;
  });
  return bin;
}
function binRanges(lows) {
  return lows.map((low, index) => {
    const next = lows[index + 1];
    return { from: low, to: next === undefined ? undefined : next - 1 };
  });
}
function medianBin(counts) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total === 0)
    return;
  let seen = 0;
  for (const [bin, n] of counts.entries()) {
    seen += n;
    if (seen >= Math.ceil(total / 2))
      return bin;
  }
  return;
}

// packages/core/src/commits/commit-style.ts
var COMMIT_TYPES = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert"
];
var COMMIT_TYPE_KEYS = [...COMMIT_TYPES, "none"];
var KNOWN_TYPES = new Set(COMMIT_TYPES);
var CONVENTIONAL = /^([a-z]+)(?:\([^()\r\n]*\))?!?: \S/i;
function commitTypeOf(subject) {
  const type = CONVENTIONAL.exec(subject)?.[1]?.toLowerCase();
  return type !== undefined && KNOWN_TYPES.has(type) ? type : "none";
}
var IMPORT_THRESHOLD = 5000;
var COMMIT_SIZE_BINS = [1, 10, 50, 200, 1000, IMPORT_THRESHOLD + 1];
var COMMIT_SIZE_RANGES = binRanges(COMMIT_SIZE_BINS);
var COMMIT_SIZE_BIN_TEXT = COMMIT_SIZE_RANGES.map(({ from, to }) => to === undefined ? `over ${(from - 1).toLocaleString("en-US")}` : `${from.toLocaleString("en-US")}-${to.toLocaleString("en-US")}`).join(", ");
function sizeBin(lines) {
  return binOf(COMMIT_SIZE_BINS, lines);
}
function binText(lows, unit = "") {
  return binRanges(lows).map(({ from, to }) => to === undefined ? `${from}${unit} or more` : `${from}-${to}${unit}`).join(", ");
}
var SUBJECT_LENGTH_BINS = [0, 30, 50, 72, 100];
var SUBJECT_LENGTH_RANGES = binRanges(SUBJECT_LENGTH_BINS);
var SUBJECT_LENGTH_BIN_TEXT = binText(SUBJECT_LENGTH_BINS);
function subjectLengthBin(subject) {
  return binOf(SUBJECT_LENGTH_BINS, Array.from(subject).length) ?? 0;
}
var SESSION_GAP_MINUTES = 120;
var SESSION_LENGTH_BINS = [0, 30, 60, 121];
var SESSION_LENGTH_RANGES = binRanges(SESSION_LENGTH_BINS);
var SESSION_LENGTH_BIN_TEXT = binText(SESSION_LENGTH_BINS, " minutes");
function sessionLengthBin(minutes) {
  return binOf(SESSION_LENGTH_BINS, minutes) ?? 0;
}
function emptySessionLengths() {
  return Array(SESSION_LENGTH_BINS.length).fill(0);
}
function sessionsByDate(times) {
  const sorted = [...times].sort((a, b) => a.at - b.at);
  const result = new Map;
  let start;
  let last = 0;
  const close = () => {
    if (start === undefined)
      return;
    const day = result.get(start.date) ?? {
      sessions: 0,
      minutes: 0,
      lengths: emptySessionLengths()
    };
    const minutes = Math.round((last - start.at) / 60000);
    day.sessions += 1;
    day.minutes += minutes;
    const bin = sessionLengthBin(minutes);
    day.lengths[bin] = (day.lengths[bin] ?? 0) + 1;
    result.set(start.date, day);
  };
  for (const time of sorted) {
    if (start === undefined || time.at - last > SESSION_GAP_MINUTES * 60000) {
      close();
      start = time;
    }
    last = time.at;
  }
  close();
  return result;
}

// packages/core/src/metrics/scope.ts
function inSpan(date, span) {
  return (span.from === undefined || date >= span.from) && (span.to === undefined || date <= span.to);
}
function rowsIn(file, scope) {
  if (scope.repo !== undefined) {
    const key = scope.repo;
    return file.repoDays.filter((row) => row.repo === key && inSpan(row.date, scope));
  }
  const group = scope.group ?? null;
  return file.days.filter((row) => row.group === group && inSpan(row.date, scope));
}
function isActive(row) {
  return row.commits + row.prsOpened + row.prsMerged + row.reviews + row.issuesOpened > 0;
}
// packages/core/src/languages/linguist-languages.json
var linguist_languages_default = {
  source: "https://github.com/github-linguist/linguist/tree/e0c78d62c42abae6122235d8e68a7aa43eef89da/lib/linguist",
  release: "v9.7.0",
  commit: "e0c78d62c42abae6122235d8e68a7aa43eef89da",
  languagesBlob: "5b18d2c97bf5cf6b102eac651e50f1b9bdc793dd",
  vendorBlob: "bf553e58dfd62e6a0d13172a384000f6ee05d6ec",
  licenseBlob: "acc8e6f251b65ba4ec1fbe79d5334cb06fc3334c",
  license: "MIT, see LINGUIST-LICENSE",
  names: [
    "1C Enterprise",
    "2-Dimensional Array",
    "4D",
    "ABAP",
    "ABAP CDS",
    "ABNF",
    "AGS Script",
    "AIDL",
    "AL",
    "ALGOL",
    "AMPL",
    "ANTLR",
    "API Blueprint",
    "APL",
    "ASL",
    "ASN.1",
    "ASP.NET",
    "ATS",
    "ActionScript",
    "Ada",
    "Adblock Filter List",
    "Adobe Font Metrics",
    "Agda",
    "Aiken",
    "Aleo",
    "Alloy",
    "Alpine Abuild",
    "Altium Designer",
    "AngelScript",
    "Answer Set Programming",
    "Ant Build System",
    "Antlers",
    "ApacheConf",
    "Apex",
    "Apollo Guidance Computer",
    "AppleScript",
    "Arc",
    "AsciiDoc",
    "AspectJ",
    "Assembly",
    "Astro",
    "Asymptote",
    "Augeas",
    "AutoHotkey",
    "AutoIt",
    "Avro IDL",
    "Awk",
    "B",
    "B (Formal Method)",
    "B4X",
    "BAML",
    "BASIC",
    "BBCode",
    "BIRD2",
    "BQN",
    "Ballerina",
    "Batchfile",
    "Beef",
    "Befunge",
    "Berry",
    "BibTeX",
    "BibTeX Style",
    "Bicep",
    "Bikeshed",
    "Bison",
    "BitBake",
    "Blade",
    "BlitzBasic",
    "BlitzMax",
    "Blueprint",
    "Bluespec",
    "Bluespec BH",
    "Boo",
    "Boogie",
    "Brainfuck",
    "BrighterScript",
    "Brightscript",
    "Browserslist",
    "Bru",
    "BuildStream",
    "C",
    "C#",
    "C++",
    "C-ObjDump",
    "C2hs Haskell",
    "C3",
    "CAP CDS",
    "CIL",
    "CLIPS",
    "CMake",
    "COBOL",
    "CODEOWNERS",
    "COLLADA",
    "CQL",
    "CSON",
    "CSS",
    "CSV",
    "CUE",
    "CWeb",
    "Cabal Config",
    "Caddyfile",
    "Cadence",
    "Cairo",
    "Cairo Zero",
    "CameLIGO",
    "Cangjie",
    "Cap'n Proto",
    "Carbon",
    "CartoCSS",
    "Ceylon",
    "Chapel",
    "Charity",
    "Checksums",
    "ChucK",
    "Circom",
    "Cirru",
    "Clarion",
    "Clarity",
    "Classic ASP",
    "Clean",
    "Click",
    "Clojure",
    "Closure Templates",
    "Cloud Firestore Security Rules",
    "Clue",
    "CoNLL-U",
    "CodeQL",
    "CoffeeScript",
    "ColdFusion",
    "ColdFusion CFC",
    "Common Lisp",
    "Common Workflow Language",
    "Component Pascal",
    "Cooklang",
    "Cool",
    "Cpp-ObjDump",
    "Creole",
    "Crystal",
    "Csound",
    "Csound Document",
    "Csound Score",
    "Cuda",
    "Cue Sheet",
    "Curry",
    "Cycript",
    "Cylc",
    "Cypher",
    "Cython",
    "D",
    "D-ObjDump",
    "D2",
    "DIGITAL Command Language",
    "DM",
    "DNS Zone",
    "DTrace",
    "Dafny",
    "Darcs Patch",
    "Dart",
    "Daslang",
    "DataWeave",
    "Debian Package Control File",
    "DenizenScript",
    "Dhall",
    "Diff",
    "DirectX 3D File",
    "Dockerfile",
    "Dogescript",
    "Dotenv",
    "Dune",
    "Dylan",
    "E",
    "E-mail",
    "EBNF",
    "ECL",
    "ECLiPSe",
    "EJS",
    "EQ",
    "Eagle",
    "Earthly",
    "Easybuild",
    "Ecere Projects",
    "Ecmarkup",
    "Edge",
    "EdgeQL",
    "EditorConfig",
    "Edje Data Collection",
    "Eiffel",
    "Elixir",
    "Elm",
    "Elvish",
    "Elvish Transcript",
    "Emacs Lisp",
    "EmberScript",
    "Erlang",
    "Euphoria",
    "F#",
    "F*",
    "FIGlet Font",
    "FIRRTL",
    "FLUX",
    "FPP",
    "Factor",
    "Fancy",
    "Fantom",
    "Faust",
    "Fennel",
    "Filebench WML",
    "Filterscript",
    "FlatBuffers",
    "Flix",
    "Fluent",
    "Formatted",
    "Forth",
    "Fortran",
    "Fortran Free Form",
    "FreeBASIC",
    "FreeMarker",
    "Frege",
    "Futhark",
    "G-code",
    "GAML",
    "GAMS",
    "GAP",
    "GCC Machine Description",
    "GDB",
    "GDScript",
    "GDShader",
    "GEDCOM",
    "GLSL",
    "GN",
    "GSC",
    "Game Maker Language",
    "Gemfile.lock",
    "Gemini",
    "Genero 4gl",
    "Genero per",
    "Genie",
    "Genshi",
    "Gentoo Ebuild",
    "Gentoo Eclass",
    "Gerber Image",
    "Gettext Catalog",
    "Gherkin",
    "Git Attributes",
    "Git Commit",
    "Git Config",
    "Git Revision List",
    "Gleam",
    "Glimmer JS",
    "Glimmer TS",
    "Glyph",
    "Glyph Bitmap Distribution Format",
    "Gno",
    "Gnuplot",
    "Go",
    "Go Checksums",
    "Go Module",
    "Go Template",
    "Go Workspace",
    "Godot Resource",
    "Golo",
    "Gosu",
    "Grace",
    "Gradle",
    "Gradle Kotlin DSL",
    "Grammatical Framework",
    "Graph Modeling Language",
    "GraphQL",
    "Graphviz (DOT)",
    "Groovy",
    "Groovy Server Pages",
    "GtkRC",
    "HAProxy",
    "HCL",
    "HIP",
    "HLSL",
    "HOCON",
    "HTML",
    "HTML+ECR",
    "HTML+EEX",
    "HTML+ERB",
    "HTML+PHP",
    "HTML+Razor",
    "HTTP",
    "HXML",
    "Hack",
    "Haml",
    "Handlebars",
    "Harbour",
    "Hare",
    "Haskell",
    "Haxe",
    "HiveQL",
    "HolyC",
    "Hosts File",
    "Hurl",
    "Hy",
    "HyPhy",
    "IDL",
    "IGOR Pro",
    "IL Assembly",
    "INI",
    "IRC log",
    "ISPC",
    "Idris",
    "Ignore List",
    "ImHex Pattern Language",
    "ImageJ Macro",
    "Imba",
    "Inform 7",
    "Ink",
    "Inno Setup",
    "Io",
    "Ioke",
    "Isabelle",
    "Isabelle ROOT",
    "J",
    "JAR Manifest",
    "JASS",
    "JCL",
    "JFlex",
    "JSON",
    "JSON with Comments",
    "JSON5",
    "JSONLD",
    "JSONiq",
    "Jac",
    "Jai",
    "Janet",
    "Jasmin",
    "Java",
    "Java Properties",
    "Java Server Pages",
    "Java Template Engine",
    "JavaScript",
    "JavaScript+ERB",
    "Jest Snapshot",
    "JetBrains MPS",
    "Jinja",
    "Jison",
    "Jison Lex",
    "Jolie",
    "Jsonnet",
    "Julia",
    "Julia REPL",
    "Jupyter Notebook",
    "Just",
    "KCL",
    "KDL",
    "KFramework",
    "KRL",
    "Kaitai Struct",
    "KakouneScript",
    "KerboScript",
    "KiCad Layout",
    "KiCad Legacy Layout",
    "KiCad Schematic",
    "Kickstart",
    "Kit",
    "KoLmafia ASH",
    "Koka",
    "Kotlin",
    "Kusto",
    "LFE",
    "LLVM",
    "LOLCODE",
    "LSL",
    "LTspice Symbol",
    "LabVIEW",
    "Lambdapi",
    "Langium",
    "Lark",
    "Lasso",
    "Latte",
    "Lean",
    "Lean 4",
    "Leo",
    "Less",
    "Lex",
    "LigoLANG",
    "LilyPond",
    "Limbo",
    "Linear Programming",
    "Linker Script",
    "Linux Kernel Module",
    "Liquid",
    "Liquidsoap",
    "Literate Agda",
    "Literate CoffeeScript",
    "Literate Haskell",
    "LiveCode Script",
    "LiveScript",
    "Lobster",
    "Logos",
    "Logtalk",
    "LookML",
    "LoomScript",
    "Lua",
    "Luau",
    "M",
    "M3U",
    "M4",
    "M4Sugar",
    "MATLAB",
    "MAXScript",
    "MDX",
    "MLIR",
    "MQL4",
    "MQL5",
    "MTML",
    "MUF",
    "Macaulay2",
    "Makefile",
    "Mako",
    "Markdown",
    "Marko",
    "Mask",
    "Mathematical Programming System",
    "Maven POM",
    "Max",
    "MeTTa",
    "Mercury",
    "Mermaid",
    "Meson",
    "Metal",
    "Microsoft Developer Studio Project",
    "Microsoft Visual Studio Solution",
    "MiniD",
    "MiniScript",
    "MiniYAML",
    "MiniZinc",
    "MiniZinc Data",
    "Mint",
    "Mirah",
    "Modelica",
    "Modula-2",
    "Modula-3",
    "Module Management System",
    "Mojo",
    "Monkey",
    "Monkey C",
    "Moocode",
    "MoonBit",
    "MoonScript",
    "Motoko",
    "Motorola 68K Assembly",
    "Move",
    "Muse",
    "Mustache",
    "Myghty",
    "NASL",
    "NCL",
    "NEON",
    "NL",
    "NMODL",
    "NPM Config",
    "NSIS",
    "NWScript",
    "Nasal",
    "Nearley",
    "Nemerle",
    "NetLinx",
    "NetLinx+ERB",
    "NetLogo",
    "NewLisp",
    "Nextflow",
    "Nginx",
    "Nickel",
    "Nim",
    "Ninja",
    "Nit",
    "Nix",
    "Noir",
    "Nu",
    "NumPy",
    "Nunjucks",
    "Nushell",
    "OASv2-json",
    "OASv2-yaml",
    "OASv3-json",
    "OASv3-yaml",
    "OCaml",
    "OMNeT++ MSG",
    "OMNeT++ NED",
    "Oberon",
    "ObjDump",
    "Object Data Instance Notation",
    "ObjectScript",
    "Objective-C",
    "Objective-C++",
    "Objective-J",
    "Odin",
    "Omgrofl",
    "Opa",
    "Opal",
    "Open Policy Agent",
    "OpenAPI Specification v2",
    "OpenAPI Specification v3",
    "OpenCL",
    "OpenEdge ABL",
    "OpenQASM",
    "OpenRC runscript",
    "OpenSCAD",
    "OpenStep Property List",
    "OpenType Feature File",
    "Option List",
    "Org",
    "OverPy",
    "OverpassQL",
    "Ox",
    "Oxygene",
    "Oz",
    "P4",
    "PDDL",
    "PEG.js",
    "PHP",
    "PLSQL",
    "PLpgSQL",
    "POV-Ray SDL",
    "Pact",
    "Pan",
    "Papyrus",
    "Parrot",
    "Parrot Assembly",
    "Parrot Internal Representation",
    "Pascal",
    "Pawn",
    "Pep8",
    "Perl",
    "Pic",
    "Pickle",
    "PicoLisp",
    "PigLatin",
    "Pike",
    "Pip Requirements",
    "Pkl",
    "PlantUML",
    "Pod",
    "Pod 6",
    "PogoScript",
    "Polar",
    "Pony",
    "Portugol",
    "PostCSS",
    "PostScript",
    "Power Query",
    "PowerBuilder",
    "PowerShell",
    "Praat",
    "Prisma",
    "Pro*C",
    "Processing",
    "Procfile",
    "Proguard",
    "Prolog",
    "Promela",
    "Propeller Spin",
    "Protocol Buffer",
    "Protocol Buffer Text Format",
    "Public Key",
    "Pug",
    "Puppet",
    "Pure Data",
    "PureBasic",
    "PureScript",
    "Pyret",
    "Python",
    "Python console",
    "Python traceback",
    "Q#",
    "QML",
    "QMake",
    "Qt Script",
    "Quake",
    "QuakeC",
    "Quartus Simulation IP",
    "QuickBASIC",
    "Quint",
    "R",
    "RAML",
    "RAScript",
    "RBS",
    "RDoc",
    "REALbasic",
    "REXX",
    "RMarkdown",
    "RON",
    "ROS Interface",
    "RPC",
    "RPGLE",
    "RPM Spec",
    "RUNOFF",
    "Racket",
    "Ragel",
    "Raku",
    "Rascal",
    "Raw token data",
    "ReScript",
    "Readline Config",
    "Reason",
    "ReasonLIGO",
    "Rebol",
    "Record Jar",
    "Red",
    "Redcode",
    "Redirect Rules",
    "Redscript",
    "Regular Expression",
    "Ren'Py",
    "RenderScript",
    "Rez",
    "Rhai",
    "Rich Text Format",
    "Ring",
    "Riot",
    "RobotFramework",
    "Robots Exclusion Rules",
    "Roc",
    "Rocq Prover",
    "Roff",
    "Roff Manpage",
    "Rouge",
    "RouterOS Script",
    "Ruby",
    "Rust",
    "SAS",
    "SCSS",
    "SELinux Policy",
    "SIP",
    "SMT",
    "SPARQL",
    "SQF",
    "SQL",
    "SQLPL",
    "SRecode Template",
    "SSH Config",
    "STAR",
    "STL",
    "STON",
    "SVG",
    "SWIG",
    "Sage",
    "Sail",
    "Salt",
    "Sass",
    "Scala",
    "Scaml",
    "Scenic",
    "Scheme",
    "Scilab",
    "Self",
    "ShaderLab",
    "Shell",
    "ShellCheck Config",
    "ShellSession",
    "Shen",
    "Sieve",
    "Simple File Verification",
    "Singularity",
    "Slang",
    "Slash",
    "Slice",
    "Slim",
    "Slint",
    "SmPL",
    "Smali",
    "Smalltalk",
    "Smarty",
    "Smithy",
    "Snakemake",
    "Solidity",
    "Soong",
    "SourcePawn",
    "SpiceDB Schema",
    "Spline Font Database",
    "Squirrel",
    "Stan",
    "Standard ML",
    "Starlark",
    "Stata",
    "StringTemplate",
    "Stylus",
    "SubRip Text",
    "SugarSS",
    "SuperCollider",
    "SurrealQL",
    "Survex data",
    "Svelte",
    "Sway",
    "Sweave",
    "Swift",
    "SystemVerilog",
    "TI Program",
    "TL-Verilog",
    "TLA",
    "TMDL",
    "TOML",
    "TSPLIB data",
    "TSQL",
    "TSV",
    "TSX",
    "TXL",
    "Tact",
    "Talon",
    "Tape",
    "Tcl",
    "Tcsh",
    "TeX",
    "Tea",
    "Teal",
    "Terra",
    "Terraform Template",
    "Texinfo",
    "Text",
    "TextGrid",
    "TextMate Properties",
    "Textile",
    "Thrift",
    "Toit",
    "Tolk",
    "Tor Config",
    "Tree-sitter Query",
    "Turing",
    "Turtle",
    "Twig",
    "Type Language",
    "TypeScript",
    "TypeSpec",
    "Typst",
    "Unified Parallel C",
    "Unity3D Asset",
    "Unix Assembly",
    "Uno",
    "UnrealScript",
    "Untyped Plutus Core",
    "UrWeb",
    "V",
    "VBA",
    "VBScript",
    "VCL",
    "VHDL",
    "Vala",
    "Valve Data Format",
    "Velocity Template Language",
    "Vento",
    "Verilog",
    "Verse",
    "Vespa Schema Definition",
    "Vim Help File",
    "Vim Snippet",
    "Vim script",
    "Visual Basic .NET",
    "Visual Basic 6.0",
    "Volt",
    "Vue",
    "Vyper",
    "WDL",
    "WGSL",
    "Wavefront Material",
    "Wavefront Object",
    "Web Ontology Language",
    "WebAssembly",
    "WebAssembly Interface Type",
    "WebIDL",
    "WebVTT",
    "Wget Config",
    "Whiley",
    "Wikitext",
    "Win32 Message File",
    "Windows Registry Entries",
    "Witcher Script",
    "Wolfram Language",
    "Wollok",
    "World of Warcraft Addon Data",
    "Wren",
    "X BitMap",
    "X Font Directory Index",
    "X PixMap",
    "X10",
    "XC",
    "XCompose",
    "XML",
    "XML Property List",
    "XPages",
    "XProc",
    "XQuery",
    "XS",
    "XSLT",
    "Xmake",
    "Xojo",
    "Xonsh",
    "Xtend",
    "YAML",
    "YANG",
    "YARA",
    "YASnippet",
    "Yacc",
    "Yul",
    "ZAP",
    "ZIL",
    "Zeek",
    "ZenScript",
    "Zephir",
    "Zig",
    "Zimpl",
    "Zmodel",
    "cURL Config",
    "crontab",
    "desktop",
    "dircolors",
    "eC",
    "edn",
    "fish",
    "hoon",
    "iCalendar",
    "jq",
    "kvlang",
    "mIRC Script",
    "mcfunction",
    "mdsvex",
    "mupad",
    "nanorc",
    "nesC",
    "ooc",
    "pkg-config",
    "q",
    "reStructuredText",
    "sed",
    "templ",
    "ucode",
    "vCard",
    "wisp",
    "xBase"
  ],
  files: {
    "1C Enterprise": {
      type: "programming",
      color: "#814ccc",
      extensions: [".bsl", ".os"]
    },
    "2-Dimensional Array": {
      type: "data",
      color: "#38761d",
      extensions: [".2da"]
    },
    "4D": {
      type: "programming",
      color: "#004289",
      extensions: [".4dm"]
    },
    ABAP: {
      type: "programming",
      color: "#e8274b",
      extensions: [".abap"]
    },
    "ABAP CDS": {
      type: "programming",
      color: "#555e25",
      extensions: [".asddls"]
    },
    ABNF: {
      type: "data",
      extensions: [".abnf"]
    },
    "AGS Script": {
      type: "programming",
      color: "#b9d9ff",
      extensions: [".asc", ".ash"]
    },
    AIDL: {
      type: "programming",
      color: "#34eb6b",
      extensions: [".aidl"]
    },
    AL: {
      type: "programming",
      color: "#3aa2b5",
      extensions: [".al"]
    },
    ALGOL: {
      type: "programming",
      color: "#d1e0db",
      extensions: [".alg"]
    },
    AMPL: {
      type: "programming",
      color: "#e6efbb",
      extensions: [".ampl", ".mod"]
    },
    ANTLR: {
      type: "programming",
      color: "#9dc3ff",
      extensions: [".g4"]
    },
    "API Blueprint": {
      type: "markup",
      color: "#2acca8",
      extensions: [".apib"]
    },
    APL: {
      type: "programming",
      color: "#5a8164",
      extensions: [".apl", ".dyalog"]
    },
    ASL: {
      type: "programming",
      extensions: [".asl", ".dsl"]
    },
    "ASN.1": {
      type: "data",
      extensions: [".asn", ".asn1"]
    },
    "ASP.NET": {
      type: "programming",
      color: "#9400ff",
      extensions: [".asax", ".ascx", ".ashx", ".asmx", ".aspx", ".axd"]
    },
    ATS: {
      type: "programming",
      color: "#1ac620",
      extensions: [".dats", ".hats", ".sats"]
    },
    ActionScript: {
      type: "programming",
      color: "#882b0f",
      extensions: [".as"]
    },
    Ada: {
      type: "programming",
      color: "#02f88c",
      extensions: [".adb", ".ada", ".ads"]
    },
    "Adblock Filter List": {
      type: "data",
      color: "#800000",
      extensions: [".txt"]
    },
    "Adobe Font Metrics": {
      type: "data",
      color: "#fa0f00",
      extensions: [".afm"]
    },
    Agda: {
      type: "programming",
      color: "#315665",
      extensions: [".agda"]
    },
    Aiken: {
      type: "programming",
      color: "#640ff8",
      extensions: [".ak"]
    },
    Aleo: {
      type: "programming",
      color: "#154bf9",
      extensions: [".aleo"]
    },
    Alloy: {
      type: "programming",
      color: "#64c800",
      extensions: [".als"]
    },
    "Alpine Abuild": {
      type: "programming",
      color: "#0d597f",
      filenames: ["APKBUILD"]
    },
    "Altium Designer": {
      type: "data",
      color: "#a89663",
      extensions: [".OutJob", ".PcbDoc", ".PrjPCB", ".SchDoc"]
    },
    AngelScript: {
      type: "programming",
      color: "#c7d7dc",
      extensions: [".as", ".angelscript"]
    },
    "Answer Set Programming": {
      type: "programming",
      color: "#a9cc29",
      extensions: [".lp"]
    },
    "Ant Build System": {
      type: "data",
      color: "#a9157e",
      filenames: ["ant.xml", "build.xml"]
    },
    Antlers: {
      type: "markup",
      color: "#ff269e",
      extensions: [".antlers.html", ".antlers.php", ".antlers.xml"]
    },
    ApacheConf: {
      type: "data",
      color: "#d12127",
      extensions: [".apacheconf", ".vhost"],
      filenames: [".htaccess", "apache2.conf", "httpd.conf"]
    },
    Apex: {
      type: "programming",
      color: "#1797c0",
      extensions: [".cls", ".apex", ".trigger"]
    },
    "Apollo Guidance Computer": {
      type: "programming",
      color: "#0b3d91",
      extensions: [".agc"]
    },
    AppleScript: {
      type: "programming",
      color: "#101f1f",
      extensions: [".applescript", ".scpt"]
    },
    Arc: {
      type: "programming",
      color: "#aa2afe",
      extensions: [".arc"]
    },
    AsciiDoc: {
      type: "prose",
      color: "#73a0c5",
      extensions: [".asciidoc", ".adoc", ".asc"]
    },
    AspectJ: {
      type: "programming",
      color: "#a957b0",
      extensions: [".aj"]
    },
    Assembly: {
      type: "programming",
      color: "#6e4c13",
      extensions: [".asm", ".a51", ".i", ".inc", ".nas", ".nasm", ".s"]
    },
    Astro: {
      type: "markup",
      color: "#ff5a03",
      extensions: [".astro"]
    },
    Asymptote: {
      type: "programming",
      color: "#ff0000",
      extensions: [".asy"]
    },
    Augeas: {
      type: "programming",
      color: "#9cc134",
      extensions: [".aug"]
    },
    AutoHotkey: {
      type: "programming",
      color: "#6594b9",
      extensions: [".ahk", ".ah1", ".ah2", ".ahkl"]
    },
    AutoIt: {
      type: "programming",
      color: "#1c3552",
      extensions: [".au3"]
    },
    "Avro IDL": {
      type: "data",
      color: "#0040ff",
      extensions: [".avdl"]
    },
    Awk: {
      type: "programming",
      color: "#c30e9b",
      extensions: [".awk", ".auk", ".gawk", ".mawk", ".nawk"]
    },
    B: {
      type: "programming",
      color: "#da7666",
      extensions: [".b"]
    },
    "B (Formal Method)": {
      type: "programming",
      color: "#8aa8c5",
      extensions: [".mch"]
    },
    B4X: {
      type: "programming",
      color: "#00e4ff",
      extensions: [".bas"]
    },
    BAML: {
      type: "programming",
      color: "#a855f7",
      extensions: [".baml"]
    },
    BASIC: {
      type: "programming",
      color: "#ff0000",
      extensions: [".bas"]
    },
    BBCode: {
      type: "markup",
      color: "#caff42",
      extensions: [".bbcode"]
    },
    BIRD2: {
      type: "data",
      color: "#b6d7e4",
      filenames: ["bird.conf"]
    },
    BQN: {
      type: "programming",
      color: "#2b7067",
      extensions: [".bqn"]
    },
    Ballerina: {
      type: "programming",
      color: "#ff5000",
      extensions: [".bal"]
    },
    Batchfile: {
      type: "programming",
      color: "#c1f12e",
      extensions: [".bat", ".cmd"],
      filenames: ["gradlew.bat", "mvnw.cmd"]
    },
    Beef: {
      type: "programming",
      color: "#a52f4e",
      extensions: [".bf"]
    },
    Befunge: {
      type: "programming",
      extensions: [".befunge", ".bf"]
    },
    Berry: {
      type: "programming",
      color: "#15a13c",
      extensions: [".be"]
    },
    BibTeX: {
      type: "markup",
      color: "#778899",
      extensions: [".bib", ".bibtex"]
    },
    "BibTeX Style": {
      type: "programming",
      extensions: [".bst"]
    },
    Bicep: {
      type: "programming",
      color: "#519aba",
      extensions: [".bicep", ".bicepparam"]
    },
    Bikeshed: {
      type: "markup",
      color: "#5562ac",
      extensions: [".bs"]
    },
    Bison: {
      type: "programming",
      color: "#6a463f",
      extensions: [".bison"]
    },
    BitBake: {
      type: "programming",
      color: "#00bce4",
      extensions: [".bb", ".bbappend", ".bbclass", ".inc"]
    },
    Blade: {
      type: "markup",
      color: "#f7523f",
      extensions: [".blade", ".blade.php"]
    },
    BlitzBasic: {
      type: "programming",
      color: "#00ffae",
      extensions: [".bb", ".decls"]
    },
    BlitzMax: {
      type: "programming",
      color: "#cd6400",
      extensions: [".bmx"]
    },
    Blueprint: {
      type: "markup",
      color: "#3584e4",
      extensions: [".blp"]
    },
    Bluespec: {
      type: "programming",
      color: "#12223c",
      extensions: [".bsv"]
    },
    "Bluespec BH": {
      type: "programming",
      color: "#12223c",
      extensions: [".bs"]
    },
    Boo: {
      type: "programming",
      color: "#d4bec1",
      extensions: [".boo"]
    },
    Boogie: {
      type: "programming",
      color: "#c80fa0",
      extensions: [".bpl"]
    },
    Brainfuck: {
      type: "programming",
      color: "#2f2530",
      extensions: [".b", ".bf"]
    },
    BrighterScript: {
      type: "programming",
      color: "#66aabb",
      extensions: [".bs"]
    },
    Brightscript: {
      type: "programming",
      color: "#662d91",
      extensions: [".brs"]
    },
    Browserslist: {
      type: "data",
      color: "#ffd539",
      filenames: [".browserslistrc", "browserslist"]
    },
    Bru: {
      type: "markup",
      color: "#f4aa41",
      extensions: [".bru"]
    },
    BuildStream: {
      type: "data",
      color: "#006bff",
      extensions: [".bst"]
    },
    C: {
      type: "programming",
      color: "#555555",
      extensions: [".c", ".cats", ".h", ".h.in", ".idc"]
    },
    "C#": {
      type: "programming",
      color: "#7355dd",
      extensions: [".cs", ".cake", ".cs.pp", ".csx", ".linq"]
    },
    "C++": {
      type: "programming",
      color: "#f34b7d",
      extensions: [
        ".cpp",
        ".c++",
        ".cc",
        ".cp",
        ".cppm",
        ".cxx",
        ".h",
        ".h++",
        ".hh",
        ".hpp",
        ".hxx",
        ".inc",
        ".inl",
        ".ino",
        ".ipp",
        ".ixx",
        ".re",
        ".tcc",
        ".tpp",
        ".txx"
      ]
    },
    "C-ObjDump": {
      type: "data",
      extensions: [".c-objdump"]
    },
    "C2hs Haskell": {
      type: "programming",
      extensions: [".chs"]
    },
    C3: {
      type: "programming",
      color: "#2563eb",
      extensions: [".c3"]
    },
    "CAP CDS": {
      type: "programming",
      color: "#0092d1",
      extensions: [".cds"]
    },
    CIL: {
      type: "data",
      extensions: [".cil"]
    },
    CLIPS: {
      type: "programming",
      color: "#00a300",
      extensions: [".clp"]
    },
    CMake: {
      type: "programming",
      color: "#da3434",
      extensions: [".cmake", ".cmake.in"],
      filenames: ["CMakeLists.txt"]
    },
    COBOL: {
      type: "programming",
      extensions: [".cob", ".cbl", ".ccp", ".cobol", ".cpy"]
    },
    CODEOWNERS: {
      type: "data",
      filenames: ["CODEOWNERS"]
    },
    COLLADA: {
      type: "data",
      color: "#f1a42b",
      extensions: [".dae"]
    },
    CQL: {
      type: "programming",
      color: "#006091",
      extensions: [".cql"]
    },
    CSON: {
      type: "data",
      color: "#244776",
      extensions: [".cson"]
    },
    CSS: {
      type: "markup",
      color: "#663399",
      extensions: [".css"]
    },
    CSV: {
      type: "data",
      color: "#237346",
      extensions: [".csv"]
    },
    CUE: {
      type: "programming",
      color: "#5886e1",
      extensions: [".cue"]
    },
    CWeb: {
      type: "programming",
      color: "#00007a",
      extensions: [".w"]
    },
    "Cabal Config": {
      type: "data",
      color: "#483465",
      extensions: [".cabal"],
      filenames: ["cabal.config", "cabal.project"]
    },
    Caddyfile: {
      type: "data",
      color: "#22b638",
      extensions: [".caddyfile"],
      filenames: ["Caddyfile"]
    },
    Cadence: {
      type: "programming",
      color: "#00ef8b",
      extensions: [".cdc"]
    },
    Cairo: {
      type: "programming",
      color: "#ff4a48",
      extensions: [".cairo"]
    },
    "Cairo Zero": {
      type: "programming",
      color: "#ff4a48",
      extensions: [".cairo"]
    },
    CameLIGO: {
      type: "programming",
      color: "#3be133",
      extensions: [".mligo"]
    },
    Cangjie: {
      type: "programming",
      color: "#00868b",
      extensions: [".cj"]
    },
    "Cap'n Proto": {
      type: "programming",
      color: "#c42727",
      extensions: [".capnp"]
    },
    Carbon: {
      type: "programming",
      color: "#222222",
      extensions: [".carbon"]
    },
    CartoCSS: {
      type: "programming",
      extensions: [".mss"]
    },
    Ceylon: {
      type: "programming",
      color: "#dfa535",
      extensions: [".ceylon"]
    },
    Chapel: {
      type: "programming",
      color: "#8dc63f",
      extensions: [".chpl"]
    },
    Charity: {
      type: "programming",
      extensions: [".ch"]
    },
    Checksums: {
      type: "data",
      extensions: [
        ".crc32",
        ".md2",
        ".md4",
        ".md5",
        ".sha1",
        ".sha2",
        ".sha224",
        ".sha256",
        ".sha256sum",
        ".sha3",
        ".sha384",
        ".sha512"
      ],
      filenames: [
        "MD5SUMS",
        "SHA1SUMS",
        "SHA256SUMS",
        "SHA256SUMS.txt",
        "SHA512SUMS",
        "checksums.txt",
        "cksums",
        "md5sum.txt"
      ]
    },
    ChucK: {
      type: "programming",
      color: "#3f8000",
      extensions: [".ck"]
    },
    Circom: {
      type: "programming",
      color: "#707575",
      extensions: [".circom"]
    },
    Cirru: {
      type: "programming",
      color: "#ccccff",
      extensions: [".cirru"]
    },
    Clarion: {
      type: "programming",
      color: "#db901e",
      extensions: [".clw"]
    },
    Clarity: {
      type: "programming",
      color: "#5546ff",
      extensions: [".clar"]
    },
    "Classic ASP": {
      type: "programming",
      color: "#6a40fd",
      extensions: [".asp"]
    },
    Clean: {
      type: "programming",
      color: "#3f85af",
      extensions: [".icl", ".dcl"]
    },
    Click: {
      type: "programming",
      color: "#e4e6f3",
      extensions: [".click"]
    },
    Clojure: {
      type: "programming",
      color: "#db5855",
      extensions: [".clj", ".bb", ".boot", ".cl2", ".cljc", ".cljs", ".cljs.hl", ".cljscm", ".cljx", ".hic"],
      filenames: ["riemann.config"]
    },
    "Closure Templates": {
      type: "markup",
      color: "#0d948f",
      extensions: [".soy"]
    },
    "Cloud Firestore Security Rules": {
      type: "data",
      color: "#ffa000",
      filenames: ["firestore.rules"]
    },
    Clue: {
      type: "programming",
      color: "#0009b5",
      extensions: [".clue"]
    },
    "CoNLL-U": {
      type: "data",
      extensions: [".conllu", ".conll"]
    },
    CodeQL: {
      type: "programming",
      color: "#140f46",
      extensions: [".ql", ".qll"]
    },
    CoffeeScript: {
      type: "programming",
      color: "#244776",
      extensions: [".coffee", "._coffee", ".cake", ".cjsx", ".coffee.erb", ".iced"],
      filenames: ["Cakefile"]
    },
    ColdFusion: {
      type: "programming",
      color: "#ed2cd6",
      extensions: [".cfm", ".cfml"]
    },
    "ColdFusion CFC": {
      type: "programming",
      color: "#ed2cd6",
      extensions: [".cfc"]
    },
    "Common Lisp": {
      type: "programming",
      color: "#3fb68b",
      extensions: [".lisp", ".asd", ".cl", ".l", ".lsp", ".ny", ".podsl", ".sexp"]
    },
    "Common Workflow Language": {
      type: "programming",
      color: "#b5314c",
      extensions: [".cwl"]
    },
    "Component Pascal": {
      type: "programming",
      color: "#b0ce4e",
      extensions: [".cp", ".cps"]
    },
    Cooklang: {
      type: "markup",
      color: "#e15a29",
      extensions: [".cook"]
    },
    Cool: {
      type: "programming",
      extensions: [".cl"]
    },
    "Cpp-ObjDump": {
      type: "data",
      extensions: [".cppobjdump", ".c++-objdump", ".c++objdump", ".cpp-objdump", ".cxx-objdump"]
    },
    Creole: {
      type: "prose",
      extensions: [".creole"]
    },
    Crystal: {
      type: "programming",
      color: "#000100",
      extensions: [".cr"]
    },
    Csound: {
      type: "programming",
      color: "#1a1a1a",
      extensions: [".orc", ".udo"]
    },
    "Csound Document": {
      type: "programming",
      color: "#1a1a1a",
      extensions: [".csd"]
    },
    "Csound Score": {
      type: "programming",
      color: "#1a1a1a",
      extensions: [".sco"]
    },
    Cuda: {
      type: "programming",
      color: "#3a4e3a",
      extensions: [".cu", ".cuh"]
    },
    "Cue Sheet": {
      type: "data",
      extensions: [".cue"]
    },
    Curry: {
      type: "programming",
      color: "#531242",
      extensions: [".curry"]
    },
    Cycript: {
      type: "programming",
      extensions: [".cy"]
    },
    Cylc: {
      type: "data",
      color: "#00b3fd",
      extensions: [".cylc"],
      filenames: ["suite.rc"]
    },
    Cypher: {
      type: "programming",
      color: "#34c0eb",
      extensions: [".cyp", ".cypher"]
    },
    Cython: {
      type: "programming",
      color: "#fedf5b",
      extensions: [".pyx", ".pxd", ".pxi"]
    },
    D: {
      type: "programming",
      color: "#ba595e",
      extensions: [".d", ".di"]
    },
    "D-ObjDump": {
      type: "data",
      extensions: [".d-objdump"]
    },
    D2: {
      type: "markup",
      color: "#526ee8",
      extensions: [".d2"]
    },
    "DIGITAL Command Language": {
      type: "programming",
      extensions: [".com"]
    },
    DM: {
      type: "programming",
      color: "#447265",
      extensions: [".dm"]
    },
    "DNS Zone": {
      type: "data",
      extensions: [".zone", ".arpa"]
    },
    DTrace: {
      type: "programming",
      extensions: [".d"]
    },
    Dafny: {
      type: "programming",
      color: "#ffec25",
      extensions: [".dfy"]
    },
    "Darcs Patch": {
      type: "data",
      color: "#8eff23",
      extensions: [".darcspatch", ".dpatch"]
    },
    Dart: {
      type: "programming",
      color: "#00b4ab",
      extensions: [".dart"]
    },
    Daslang: {
      type: "programming",
      color: "#d3d3d3",
      extensions: [".das"]
    },
    DataWeave: {
      type: "programming",
      color: "#003a52",
      extensions: [".dwl"]
    },
    "Debian Package Control File": {
      type: "data",
      color: "#d70751",
      extensions: [".dsc"]
    },
    DenizenScript: {
      type: "programming",
      color: "#fbee96",
      extensions: [".dsc"]
    },
    Dhall: {
      type: "programming",
      color: "#dfafff",
      extensions: [".dhall"]
    },
    Diff: {
      type: "data",
      extensions: [".diff", ".patch"]
    },
    "DirectX 3D File": {
      type: "data",
      color: "#aace60",
      extensions: [".x"]
    },
    Dockerfile: {
      type: "programming",
      color: "#384d54",
      extensions: [".dockerfile", ".containerfile"],
      filenames: ["Containerfile", "Dockerfile"]
    },
    Dogescript: {
      type: "programming",
      color: "#cca760",
      extensions: [".djs"]
    },
    Dotenv: {
      type: "data",
      color: "#e5d559",
      extensions: [".env"],
      filenames: [
        ".env",
        ".env.ci",
        ".env.dev",
        ".env.development",
        ".env.development.local",
        ".env.example",
        ".env.local",
        ".env.prod",
        ".env.production",
        ".env.sample",
        ".env.staging",
        ".env.template",
        ".env.test",
        ".env.testing"
      ]
    },
    Dune: {
      type: "programming",
      color: "#89421e",
      filenames: ["dune-project"]
    },
    Dylan: {
      type: "programming",
      color: "#6c616e",
      extensions: [".dylan", ".dyl", ".intr", ".lid"]
    },
    E: {
      type: "programming",
      color: "#ccce35",
      extensions: [".e"]
    },
    "E-mail": {
      type: "data",
      extensions: [".eml", ".mbox"]
    },
    EBNF: {
      type: "data",
      extensions: [".ebnf"]
    },
    ECL: {
      type: "programming",
      color: "#8a1267",
      extensions: [".ecl", ".eclxml"]
    },
    ECLiPSe: {
      type: "programming",
      color: "#001d9d",
      extensions: [".ecl"]
    },
    EJS: {
      type: "markup",
      color: "#a91e50",
      extensions: [".ejs", ".ect", ".ejs.t", ".jst"]
    },
    EQ: {
      type: "programming",
      color: "#a78649",
      extensions: [".eq"]
    },
    Eagle: {
      type: "data",
      extensions: [".sch", ".brd"]
    },
    Earthly: {
      type: "programming",
      color: "#2af0ff",
      filenames: ["Earthfile"]
    },
    Easybuild: {
      type: "data",
      color: "#069406",
      extensions: [".eb"]
    },
    "Ecere Projects": {
      type: "data",
      color: "#913960",
      extensions: [".epj"]
    },
    Ecmarkup: {
      type: "markup",
      color: "#eb8131",
      extensions: [".html"]
    },
    Edge: {
      type: "markup",
      color: "#0dffe0",
      extensions: [".edge"]
    },
    EdgeQL: {
      type: "programming",
      color: "#31a7ff",
      extensions: [".edgeql", ".esdl"]
    },
    EditorConfig: {
      type: "data",
      color: "#fff1f2",
      extensions: [".editorconfig"],
      filenames: [".editorconfig"]
    },
    "Edje Data Collection": {
      type: "data",
      extensions: [".edc"]
    },
    Eiffel: {
      type: "programming",
      color: "#4d6977",
      extensions: [".e"]
    },
    Elixir: {
      type: "programming",
      color: "#6e4a7e",
      extensions: [".ex", ".exs"],
      filenames: ["mix.lock"]
    },
    Elm: {
      type: "programming",
      color: "#60b5cc",
      extensions: [".elm"]
    },
    Elvish: {
      type: "programming",
      color: "#55bb55",
      extensions: [".elv"]
    },
    "Elvish Transcript": {
      type: "programming",
      color: "#55bb55"
    },
    "Emacs Lisp": {
      type: "programming",
      color: "#c065db",
      extensions: [".el", ".emacs", ".emacs.desktop"],
      filenames: [
        ".abbrev_defs",
        ".emacs",
        ".emacs.desktop",
        ".gnus",
        ".spacemacs",
        ".viper",
        "Cask",
        "Eask",
        "Project.ede",
        "_emacs",
        "abbrev_defs"
      ]
    },
    EmberScript: {
      type: "programming",
      color: "#fff4f3",
      extensions: [".em", ".emberscript"]
    },
    Erlang: {
      type: "programming",
      color: "#b83998",
      extensions: [".erl", ".app", ".app.src", ".es", ".escript", ".hrl", ".xrl", ".yrl"],
      filenames: ["Emakefile", "rebar.config", "rebar.config.lock", "rebar.lock"]
    },
    Euphoria: {
      type: "programming",
      color: "#ff790b",
      extensions: [".e", ".ex"]
    },
    "F#": {
      type: "programming",
      color: "#b845fc",
      extensions: [".fs", ".fsi", ".fsx"]
    },
    "F*": {
      type: "programming",
      color: "#572e30",
      extensions: [".fst", ".fsti"]
    },
    "FIGlet Font": {
      type: "data",
      color: "#ffddbb",
      extensions: [".flf"]
    },
    FIRRTL: {
      type: "programming",
      color: "#2f632f",
      extensions: [".fir"]
    },
    FLUX: {
      type: "programming",
      color: "#88ccff",
      extensions: [".fx", ".flux"]
    },
    FPP: {
      type: "programming",
      color: "#d37327",
      extensions: [".fpp", ".fppi"]
    },
    Factor: {
      type: "programming",
      color: "#636746",
      extensions: [".factor"],
      filenames: [".factor-boot-rc", ".factor-rc"]
    },
    Fancy: {
      type: "programming",
      color: "#7b9db4",
      extensions: [".fy", ".fancypack"],
      filenames: ["Fakefile"]
    },
    Fantom: {
      type: "programming",
      color: "#14253c",
      extensions: [".fan"]
    },
    Faust: {
      type: "programming",
      color: "#c37240",
      extensions: [".dsp"]
    },
    Fennel: {
      type: "programming",
      color: "#fff3d7",
      extensions: [".fnl"]
    },
    "Filebench WML": {
      type: "programming",
      color: "#f6b900",
      extensions: [".f"]
    },
    Filterscript: {
      type: "programming",
      extensions: [".fs"]
    },
    FlatBuffers: {
      type: "data",
      color: "#ed284a",
      extensions: [".fbs"]
    },
    Flix: {
      type: "programming",
      color: "#d44a45",
      extensions: [".flix"]
    },
    Fluent: {
      type: "programming",
      color: "#ffcc33",
      extensions: [".ftl"]
    },
    Formatted: {
      type: "data",
      extensions: [".for", ".eam.fs"]
    },
    Forth: {
      type: "programming",
      color: "#341708",
      extensions: [".fth", ".4th", ".f", ".for", ".forth", ".fr", ".frt", ".fs"]
    },
    Fortran: {
      type: "programming",
      color: "#4d41b1",
      extensions: [".f", ".f77", ".for", ".fpp"]
    },
    "Fortran Free Form": {
      type: "programming",
      color: "#4d41b1",
      extensions: [".f90", ".f03", ".f08", ".f95"]
    },
    FreeBASIC: {
      type: "programming",
      color: "#141ac9",
      extensions: [".bi", ".bas"]
    },
    FreeMarker: {
      type: "programming",
      color: "#0050b2",
      extensions: [".ftl", ".ftlh"]
    },
    Frege: {
      type: "programming",
      color: "#00cafe",
      extensions: [".fr"]
    },
    Futhark: {
      type: "programming",
      color: "#5f021f",
      extensions: [".fut"]
    },
    "G-code": {
      type: "programming",
      color: "#d08cf2",
      extensions: [".g", ".cnc", ".gco", ".gcode"]
    },
    GAML: {
      type: "programming",
      color: "#ffc766",
      extensions: [".gaml"]
    },
    GAMS: {
      type: "programming",
      color: "#f49a22",
      extensions: [".gms"]
    },
    GAP: {
      type: "programming",
      color: "#0000cc",
      extensions: [".g", ".gap", ".gd", ".gi", ".tst"]
    },
    "GCC Machine Description": {
      type: "programming",
      color: "#ffcfab",
      extensions: [".md"]
    },
    GDB: {
      type: "programming",
      extensions: [".gdb", ".gdbinit"]
    },
    GDScript: {
      type: "programming",
      color: "#355570",
      extensions: [".gd"]
    },
    GDShader: {
      type: "programming",
      color: "#478cbf",
      extensions: [".gdshader", ".gdshaderinc"]
    },
    GEDCOM: {
      type: "data",
      color: "#003058",
      extensions: [".ged"]
    },
    GLSL: {
      type: "programming",
      color: "#5686a5",
      extensions: [
        ".glsl",
        ".fp",
        ".frag",
        ".frg",
        ".fs",
        ".fsh",
        ".fshader",
        ".geo",
        ".geom",
        ".glslf",
        ".glslv",
        ".gs",
        ".gshader",
        ".rchit",
        ".rmiss",
        ".shader",
        ".tesc",
        ".tese",
        ".vert",
        ".vrx",
        ".vs",
        ".vsh",
        ".vshader"
      ]
    },
    GN: {
      type: "data",
      extensions: [".gn", ".gni"],
      filenames: [".gn"]
    },
    GSC: {
      type: "programming",
      color: "#ff6800",
      extensions: [".gsc", ".csc", ".gsh"]
    },
    "Game Maker Language": {
      type: "programming",
      color: "#71b417",
      extensions: [".gml"]
    },
    "Gemfile.lock": {
      type: "data",
      color: "#701516",
      filenames: ["Gemfile.lock"]
    },
    Gemini: {
      type: "prose",
      color: "#ff6900",
      extensions: [".gmi"]
    },
    "Genero 4gl": {
      type: "programming",
      color: "#63408e",
      extensions: [".4gl"]
    },
    "Genero per": {
      type: "markup",
      color: "#d8df39",
      extensions: [".per"]
    },
    Genie: {
      type: "programming",
      color: "#fb855d",
      extensions: [".gs"]
    },
    Genshi: {
      type: "programming",
      color: "#951531",
      extensions: [".kid"]
    },
    "Gentoo Ebuild": {
      type: "programming",
      color: "#9400ff",
      extensions: [".ebuild"]
    },
    "Gentoo Eclass": {
      type: "programming",
      color: "#9400ff",
      extensions: [".eclass"]
    },
    "Gerber Image": {
      type: "data",
      color: "#d20b00",
      extensions: [
        ".gbr",
        ".cmp",
        ".gbl",
        ".gbo",
        ".gbp",
        ".gbs",
        ".gko",
        ".gml",
        ".gpb",
        ".gpt",
        ".gtl",
        ".gto",
        ".gtp",
        ".gts",
        ".ncl",
        ".sol"
      ]
    },
    "Gettext Catalog": {
      type: "prose",
      extensions: [".po", ".pot"]
    },
    Gherkin: {
      type: "programming",
      color: "#5b2063",
      extensions: [".feature", ".story"]
    },
    "Git Attributes": {
      type: "data",
      color: "#f44d27",
      filenames: [".gitattributes"]
    },
    "Git Commit": {
      type: "data",
      color: "#f44d27",
      filenames: [".gitmessage", "COMMIT_EDITMSG"]
    },
    "Git Config": {
      type: "data",
      color: "#f44d27",
      extensions: [".gitconfig"],
      filenames: [".gitconfig", ".gitmodules", ".tgitconfig", "config.worktree"]
    },
    "Git Revision List": {
      type: "data",
      color: "#f44d27",
      filenames: [".git-blame-ignore-revs"]
    },
    Gleam: {
      type: "programming",
      color: "#ffaff3",
      extensions: [".gleam"]
    },
    "Glimmer JS": {
      type: "programming",
      color: "#f5835f",
      extensions: [".gjs"]
    },
    "Glimmer TS": {
      type: "programming",
      color: "#3178c6",
      extensions: [".gts"]
    },
    Glyph: {
      type: "programming",
      color: "#c1ac7f",
      extensions: [".glf"]
    },
    "Glyph Bitmap Distribution Format": {
      type: "data",
      extensions: [".bdf"]
    },
    Gno: {
      type: "programming",
      color: "#226c57",
      extensions: [".gno"]
    },
    Gnuplot: {
      type: "programming",
      color: "#f0a9f0",
      extensions: [".gp", ".gnu", ".gnuplot", ".p", ".plot", ".plt"]
    },
    Go: {
      type: "programming",
      color: "#00add8",
      extensions: [".go"]
    },
    "Go Checksums": {
      type: "data",
      color: "#00add8",
      filenames: ["go.sum", "go.work.sum"]
    },
    "Go Module": {
      type: "data",
      color: "#00add8",
      filenames: ["go.mod"]
    },
    "Go Template": {
      type: "markup",
      color: "#00add8",
      extensions: [".gohtml", ".gotmpl", ".html.tmpl", ".tmpl", ".tpl"],
      filenames: ["_helpers.tpl"]
    },
    "Go Workspace": {
      type: "data",
      color: "#00add8",
      filenames: ["go.work"]
    },
    "Godot Resource": {
      type: "data",
      color: "#355570",
      extensions: [".gdnlib", ".gdns", ".tres", ".tscn"],
      filenames: ["project.godot"]
    },
    Golo: {
      type: "programming",
      color: "#88562a",
      extensions: [".golo"]
    },
    Gosu: {
      type: "programming",
      color: "#82937f",
      extensions: [".gs", ".gst", ".gsx", ".vark"]
    },
    Grace: {
      type: "programming",
      color: "#615f8b",
      extensions: [".grace"]
    },
    Gradle: {
      type: "data",
      color: "#02303a",
      extensions: [".gradle"]
    },
    "Gradle Kotlin DSL": {
      type: "data",
      color: "#02303a",
      extensions: [".gradle.kts"]
    },
    "Grammatical Framework": {
      type: "programming",
      color: "#ff0000",
      extensions: [".gf"]
    },
    "Graph Modeling Language": {
      type: "data",
      extensions: [".gml"]
    },
    GraphQL: {
      type: "data",
      color: "#e10098",
      extensions: [".graphql", ".gql", ".graphqls"]
    },
    "Graphviz (DOT)": {
      type: "data",
      color: "#2596be",
      extensions: [".dot", ".gv"]
    },
    Groovy: {
      type: "programming",
      color: "#4298b8",
      extensions: [".groovy", ".grt", ".gtpl", ".gvy"],
      filenames: ["Jenkinsfile"]
    },
    "Groovy Server Pages": {
      type: "programming",
      color: "#4298b8",
      extensions: [".gsp"]
    },
    GtkRC: {
      type: "data",
      color: "#7fe719",
      extensions: [".gtkrc"],
      filenames: ["gtkrc", "gtkrc-2.0"]
    },
    HAProxy: {
      type: "data",
      color: "#106da9",
      extensions: [".cfg"],
      filenames: ["haproxy.cfg"]
    },
    HCL: {
      type: "programming",
      color: "#844fba",
      extensions: [".hcl", ".nomad", ".tf", ".tfvars", ".tofu", ".workflow"]
    },
    HIP: {
      type: "programming",
      color: "#4f3a4f",
      extensions: [".hip"]
    },
    HLSL: {
      type: "programming",
      color: "#aace60",
      extensions: [".hlsl", ".cginc", ".fx", ".fxh", ".hlsli"]
    },
    HOCON: {
      type: "data",
      color: "#9ff8ee",
      extensions: [".hocon"],
      filenames: [".scalafix.conf", ".scalafmt.conf"]
    },
    HTML: {
      type: "markup",
      color: "#e34c26",
      extensions: [".html", ".hta", ".htm", ".html.hl", ".inc", ".xht", ".xhtml"]
    },
    "HTML+ECR": {
      type: "markup",
      color: "#2e1052",
      extensions: [".ecr"]
    },
    "HTML+EEX": {
      type: "markup",
      color: "#6e4a7e",
      extensions: [".html.eex", ".heex", ".leex"]
    },
    "HTML+ERB": {
      type: "markup",
      color: "#701516",
      extensions: [".erb", ".erb.deface", ".rhtml"]
    },
    "HTML+PHP": {
      type: "markup",
      color: "#4f5d95",
      extensions: [".phtml"]
    },
    "HTML+Razor": {
      type: "markup",
      color: "#512be4",
      extensions: [".cshtml", ".razor"]
    },
    HTTP: {
      type: "data",
      color: "#005c9c",
      extensions: [".http"]
    },
    HXML: {
      type: "data",
      color: "#f68712",
      extensions: [".hxml"]
    },
    Hack: {
      type: "programming",
      color: "#878787",
      extensions: [".hack", ".hh", ".hhi", ".php"]
    },
    Haml: {
      type: "markup",
      color: "#ece2a9",
      extensions: [".haml", ".haml.deface"]
    },
    Handlebars: {
      type: "markup",
      color: "#f7931e",
      extensions: [".handlebars", ".hbs"]
    },
    Harbour: {
      type: "programming",
      color: "#0e60e3",
      extensions: [".hb"]
    },
    Hare: {
      type: "programming",
      color: "#9d7424",
      extensions: [".ha"]
    },
    Haskell: {
      type: "programming",
      color: "#5e5086",
      extensions: [".hs", ".hs-boot", ".hsc"]
    },
    Haxe: {
      type: "programming",
      color: "#df7900",
      extensions: [".hx", ".hxsl"]
    },
    HiveQL: {
      type: "programming",
      color: "#dce200",
      extensions: [".q", ".hql"]
    },
    HolyC: {
      type: "programming",
      color: "#ffefaf",
      extensions: [".hc"]
    },
    "Hosts File": {
      type: "data",
      color: "#308888",
      filenames: ["HOSTS", "hosts", "hosts.txt"]
    },
    Hurl: {
      type: "programming",
      color: "#ff0288",
      extensions: [".hurl"]
    },
    Hy: {
      type: "programming",
      color: "#7790b2",
      extensions: [".hy"]
    },
    HyPhy: {
      type: "programming",
      extensions: [".bf"]
    },
    IDL: {
      type: "programming",
      color: "#a3522f",
      extensions: [".pro", ".dlm"]
    },
    "IGOR Pro": {
      type: "programming",
      color: "#0000cc",
      extensions: [".ipf"]
    },
    "IL Assembly": {
      type: "programming",
      color: "#512bd4",
      extensions: [".il"]
    },
    INI: {
      type: "data",
      color: "#d1dbe0",
      extensions: [
        ".ini",
        ".cfg",
        ".cnf",
        ".container",
        ".dof",
        ".frm",
        ".lektorproject",
        ".mount",
        ".network",
        ".prefs",
        ".pro",
        ".properties",
        ".service",
        ".socket",
        ".target",
        ".timer",
        ".url"
      ],
      filenames: [
        ".buckconfig",
        ".coveragerc",
        ".flake8",
        ".gitreview",
        ".pylintrc",
        "HOSTS",
        "buildozer.spec",
        "hosts",
        "pylintrc",
        "vlcrc"
      ]
    },
    "IRC log": {
      type: "data",
      extensions: [".irclog", ".weechatlog"]
    },
    ISPC: {
      type: "programming",
      color: "#2d68b1",
      extensions: [".ispc"]
    },
    Idris: {
      type: "programming",
      color: "#b30000",
      extensions: [".idr", ".lidr"]
    },
    "Ignore List": {
      type: "data",
      color: "#000000",
      extensions: [".gitignore"],
      filenames: [
        ".agignore",
        ".atomignore",
        ".babelignore",
        ".bzrignore",
        ".ckignore",
        ".coffeelintignore",
        ".cvsignore",
        ".dockerignore",
        ".easignore",
        ".eleventyignore",
        ".eslint-ignore",
        ".eslintignore",
        ".gitignore",
        ".ignore",
        ".markdownlintignore",
        ".nodemonignore",
        ".npmignore",
        ".prettierignore",
        ".rgignore",
        ".stylelintignore",
        ".vercelignore",
        ".vscodeignore",
        "gitignore-global",
        "gitignore_global"
      ]
    },
    "ImHex Pattern Language": {
      type: "programming",
      color: "#3a6be0",
      extensions: [".hexpat"]
    },
    "ImageJ Macro": {
      type: "programming",
      color: "#99aaff",
      extensions: [".ijm"]
    },
    Imba: {
      type: "programming",
      color: "#16cec6",
      extensions: [".imba"]
    },
    "Inform 7": {
      type: "programming",
      extensions: [".ni", ".i7x"]
    },
    Ink: {
      type: "programming",
      extensions: [".ink"]
    },
    "Inno Setup": {
      type: "programming",
      color: "#264b99",
      extensions: [".iss", ".isl"]
    },
    Io: {
      type: "programming",
      color: "#a9188d",
      extensions: [".io"]
    },
    Ioke: {
      type: "programming",
      color: "#078193",
      extensions: [".ik"]
    },
    Isabelle: {
      type: "programming",
      color: "#fefe00",
      extensions: [".thy"]
    },
    "Isabelle ROOT": {
      type: "programming",
      color: "#fefe00",
      filenames: ["ROOT"]
    },
    J: {
      type: "programming",
      color: "#9eedff",
      extensions: [".ijs"]
    },
    "JAR Manifest": {
      type: "data",
      color: "#b07219",
      filenames: ["MANIFEST.MF"]
    },
    JASS: {
      type: "programming",
      color: "#ff0303",
      extensions: [".j"]
    },
    JCL: {
      type: "programming",
      color: "#d90e09",
      extensions: [".jcl"]
    },
    JFlex: {
      type: "programming",
      color: "#dbca00",
      extensions: [".flex", ".jflex"]
    },
    JSON: {
      type: "data",
      color: "#292929",
      extensions: [
        ".json",
        ".4DForm",
        ".4DProject",
        ".avsc",
        ".geojson",
        ".gltf",
        ".har",
        ".ice",
        ".JSON-tmLanguage",
        ".json.example",
        ".jsonl",
        ".mcmeta",
        ".sarif",
        ".slnlaunch",
        ".tact",
        ".tfstate",
        ".tfstate.backup",
        ".topojson",
        ".webapp",
        ".webmanifest",
        ".yy",
        ".yyp"
      ],
      filenames: [
        ".all-contributorsrc",
        ".arcconfig",
        ".auto-changelog",
        ".c8rc",
        ".htmlhintrc",
        ".imgbotconfig",
        ".nycrc",
        ".releaserc",
        ".secrets.baseline",
        ".tern-config",
        ".tern-project",
        ".watchmanconfig",
        "MODULE.bazel.lock",
        "Package.resolved",
        "Pipfile.lock",
        "bun.lock",
        "composer.lock",
        "deno.lock",
        "flake.lock",
        "mcmod.info"
      ]
    },
    "JSON with Comments": {
      type: "data",
      color: "#292929",
      extensions: [
        ".jsonc",
        ".code-snippets",
        ".code-workspace",
        ".hujson",
        ".sublime-build",
        ".sublime-color-scheme",
        ".sublime-commands",
        ".sublime-completions",
        ".sublime-keymap",
        ".sublime-macro",
        ".sublime-menu",
        ".sublime-mousemap",
        ".sublime-project",
        ".sublime-settings",
        ".sublime-theme",
        ".sublime-workspace",
        ".sublime_metrics",
        ".sublime_session",
        ".tsconfig.json"
      ],
      filenames: [
        ".babelrc",
        ".devcontainer.json",
        ".eslintrc",
        ".eslintrc.json",
        ".jscsrc",
        ".jshintrc",
        ".jslintrc",
        ".oxlintrc.json",
        ".swcrc",
        "api-extractor.json",
        "devcontainer.json",
        "jsconfig.json",
        "language-configuration.json",
        "tsconfig.json",
        "tslint.json"
      ]
    },
    JSON5: {
      type: "data",
      color: "#267cb9",
      extensions: [".json5"]
    },
    JSONLD: {
      type: "data",
      color: "#0c479c",
      extensions: [".jsonld"]
    },
    JSONiq: {
      type: "programming",
      color: "#40d47e",
      extensions: [".jq"]
    },
    Jac: {
      type: "programming",
      color: "#fc792d",
      extensions: [".jac"]
    },
    Jai: {
      type: "programming",
      color: "#ab8b4b",
      extensions: [".jai"]
    },
    Janet: {
      type: "programming",
      color: "#0886a5",
      extensions: [".janet"]
    },
    Jasmin: {
      type: "programming",
      color: "#d03600",
      extensions: [".j"]
    },
    Java: {
      type: "programming",
      color: "#b07219",
      extensions: [".java", ".jav", ".jsh"]
    },
    "Java Properties": {
      type: "data",
      color: "#2a6277",
      extensions: [".properties"]
    },
    "Java Server Pages": {
      type: "programming",
      color: "#2a6277",
      extensions: [".jsp", ".tag"]
    },
    "Java Template Engine": {
      type: "programming",
      color: "#2a6277",
      extensions: [".jte"]
    },
    JavaScript: {
      type: "programming",
      color: "#f1e05a",
      extensions: [
        ".js",
        "._js",
        ".bones",
        ".cjs",
        ".es",
        ".es6",
        ".frag",
        ".gs",
        ".jake",
        ".javascript",
        ".jsb",
        ".jscad",
        ".jsfl",
        ".jslib",
        ".jsm",
        ".jspre",
        ".jss",
        ".jsx",
        ".mjs",
        ".njs",
        ".pac",
        ".sjs",
        ".ssjs",
        ".xsjs",
        ".xsjslib"
      ],
      filenames: ["Jakefile"]
    },
    "JavaScript+ERB": {
      type: "programming",
      color: "#f1e05a",
      extensions: [".js.erb"]
    },
    "Jest Snapshot": {
      type: "data",
      color: "#15c213",
      extensions: [".snap"]
    },
    "JetBrains MPS": {
      type: "programming",
      color: "#21d789",
      extensions: [".mps", ".mpl", ".msd"]
    },
    Jinja: {
      type: "markup",
      color: "#a52a22",
      extensions: [".jinja", ".j2", ".jinja2"]
    },
    Jison: {
      type: "programming",
      color: "#56b3cb",
      extensions: [".jison"]
    },
    "Jison Lex": {
      type: "programming",
      color: "#56b3cb",
      extensions: [".jisonlex"]
    },
    Jolie: {
      type: "programming",
      color: "#843179",
      extensions: [".ol", ".iol"]
    },
    Jsonnet: {
      type: "programming",
      color: "#0064bd",
      extensions: [".jsonnet", ".libsonnet"]
    },
    Julia: {
      type: "programming",
      color: "#a270ba",
      extensions: [".jl"]
    },
    "Julia REPL": {
      type: "programming",
      color: "#a270ba"
    },
    "Jupyter Notebook": {
      type: "markup",
      color: "#da5b0b",
      extensions: [".ipynb"],
      filenames: ["Notebook"]
    },
    Just: {
      type: "programming",
      color: "#384d54",
      extensions: [".just"],
      filenames: [".JUSTFILE", ".Justfile", ".justfile", "JUSTFILE", "Justfile", "justfile"]
    },
    KCL: {
      type: "programming",
      color: "#7ababf",
      extensions: [".k"],
      filenames: ["kcl.mod", "kcl.mod.lock"]
    },
    KDL: {
      type: "data",
      color: "#ffb3b3",
      extensions: [".kdl"]
    },
    KFramework: {
      type: "programming",
      color: "#4195c5",
      extensions: [".k"]
    },
    KRL: {
      type: "programming",
      color: "#28430a",
      extensions: [".krl"]
    },
    "Kaitai Struct": {
      type: "programming",
      color: "#773b37",
      extensions: [".ksy"]
    },
    KakouneScript: {
      type: "programming",
      color: "#6f8042",
      extensions: [".kak"],
      filenames: ["kakrc"]
    },
    KerboScript: {
      type: "programming",
      color: "#41adf0",
      extensions: [".ks"]
    },
    "KiCad Layout": {
      type: "data",
      color: "#2f4aab",
      extensions: [".kicad_pcb", ".kicad_mod", ".kicad_wks"],
      filenames: ["fp-lib-table"]
    },
    "KiCad Legacy Layout": {
      type: "data",
      color: "#2f4aab",
      extensions: [".brd"]
    },
    "KiCad Schematic": {
      type: "data",
      color: "#2f4aab",
      extensions: [".kicad_sch", ".kicad_sym", ".sch"]
    },
    Kickstart: {
      type: "data",
      extensions: [".ks"]
    },
    Kit: {
      type: "markup",
      extensions: [".kit"]
    },
    "KoLmafia ASH": {
      type: "programming",
      color: "#b9d9b9",
      extensions: [".ash"]
    },
    Koka: {
      type: "programming",
      color: "#215166",
      extensions: [".kk"]
    },
    Kotlin: {
      type: "programming",
      color: "#a97bff",
      extensions: [".kt", ".ktm", ".kts"]
    },
    Kusto: {
      type: "data",
      extensions: [".csl", ".kql"]
    },
    LFE: {
      type: "programming",
      color: "#4c3023",
      extensions: [".lfe"]
    },
    LLVM: {
      type: "programming",
      color: "#185619",
      extensions: [".ll"]
    },
    LOLCODE: {
      type: "programming",
      color: "#cc9900",
      extensions: [".lol"]
    },
    LSL: {
      type: "programming",
      color: "#3d9970",
      extensions: [".lsl", ".lslp"]
    },
    "LTspice Symbol": {
      type: "data",
      extensions: [".asy"]
    },
    LabVIEW: {
      type: "programming",
      color: "#fede06",
      extensions: [".lvproj", ".lvclass", ".lvlib"]
    },
    Lambdapi: {
      type: "programming",
      color: "#8027a3",
      extensions: [".lp"]
    },
    Langium: {
      type: "programming",
      color: "#2c8c87",
      extensions: [".langium"]
    },
    Lark: {
      type: "data",
      color: "#2980b9",
      extensions: [".lark"]
    },
    Lasso: {
      type: "programming",
      color: "#999999",
      extensions: [".lasso", ".las", ".lasso8", ".lasso9"]
    },
    Latte: {
      type: "markup",
      color: "#f2a542",
      extensions: [".latte"]
    },
    Lean: {
      type: "programming",
      extensions: [".lean", ".hlean"]
    },
    "Lean 4": {
      type: "programming",
      extensions: [".lean"]
    },
    Leo: {
      type: "programming",
      color: "#c4ffc2",
      extensions: [".leo"]
    },
    Less: {
      type: "markup",
      color: "#1d365d",
      extensions: [".less"]
    },
    Lex: {
      type: "programming",
      color: "#dbca00",
      extensions: [".l", ".lex"],
      filenames: ["Lexer.x", "lexer.x"]
    },
    LigoLANG: {
      type: "programming",
      color: "#0e74ff",
      extensions: [".ligo"]
    },
    LilyPond: {
      type: "programming",
      color: "#9ccc7c",
      extensions: [".ly", ".ily"]
    },
    Limbo: {
      type: "programming",
      extensions: [".b", ".m"]
    },
    "Linear Programming": {
      type: "programming",
      extensions: [".lp"]
    },
    "Linker Script": {
      type: "programming",
      extensions: [".ld", ".lds", ".x"],
      filenames: ["ld.script"]
    },
    "Linux Kernel Module": {
      type: "data",
      extensions: [".mod"]
    },
    Liquid: {
      type: "markup",
      color: "#67b8de",
      extensions: [".liquid"]
    },
    Liquidsoap: {
      type: "programming",
      color: "#990066",
      extensions: [".liq"]
    },
    "Literate Agda": {
      type: "programming",
      color: "#315665",
      extensions: [".lagda"]
    },
    "Literate CoffeeScript": {
      type: "programming",
      color: "#244776",
      extensions: [".litcoffee", ".coffee.md"]
    },
    "Literate Haskell": {
      type: "programming",
      color: "#5e5086",
      extensions: [".lhs"]
    },
    "LiveCode Script": {
      type: "programming",
      color: "#0c5ba5",
      extensions: [".livecodescript"]
    },
    LiveScript: {
      type: "programming",
      color: "#499886",
      extensions: [".ls", "._ls"],
      filenames: ["Slakefile"]
    },
    Lobster: {
      type: "programming",
      color: "#f95428",
      extensions: [".lobster"]
    },
    Logos: {
      type: "programming",
      extensions: [".xm", ".x", ".xi"]
    },
    Logtalk: {
      type: "programming",
      color: "#295b9a",
      extensions: [".lgt", ".logtalk"]
    },
    LookML: {
      type: "programming",
      color: "#652b81",
      extensions: [".lkml", ".lookml"]
    },
    LoomScript: {
      type: "programming",
      extensions: [".ls"]
    },
    Lua: {
      type: "programming",
      color: "#000080",
      extensions: [".lua", ".fcgi", ".nse", ".p8", ".pd_lua", ".rbxs", ".rockspec", ".wlua"],
      filenames: [".luacheckrc"]
    },
    Luau: {
      type: "programming",
      color: "#00a2ff",
      extensions: [".luau"]
    },
    M: {
      type: "programming",
      extensions: [".mumps", ".m"]
    },
    M3U: {
      type: "data",
      color: "#179c7d",
      extensions: [".m3u", ".m3u8"]
    },
    M4: {
      type: "programming",
      extensions: [".m4", ".mc"]
    },
    M4Sugar: {
      type: "programming",
      extensions: [".m4"],
      filenames: ["configure.ac"]
    },
    MATLAB: {
      type: "programming",
      color: "#e16737",
      extensions: [".matlab", ".m"]
    },
    MAXScript: {
      type: "programming",
      color: "#00a6a6",
      extensions: [".ms", ".mcr"]
    },
    MDX: {
      type: "markup",
      color: "#fcb32c",
      extensions: [".mdx"]
    },
    MLIR: {
      type: "programming",
      color: "#5ec8db",
      extensions: [".mlir"]
    },
    MQL4: {
      type: "programming",
      color: "#62a8d6",
      extensions: [".mq4", ".mqh"]
    },
    MQL5: {
      type: "programming",
      color: "#4a76b8",
      extensions: [".mq5", ".mqh"]
    },
    MTML: {
      type: "markup",
      color: "#b7e1f4",
      extensions: [".mtml"]
    },
    MUF: {
      type: "programming",
      extensions: [".muf", ".m"]
    },
    Macaulay2: {
      type: "programming",
      color: "#d8ffff",
      extensions: [".m2"]
    },
    Makefile: {
      type: "programming",
      color: "#427819",
      extensions: [".mak", ".d", ".make", ".makefile", ".mk", ".mkfile"],
      filenames: [
        "BSDmakefile",
        "GNUmakefile",
        "Kbuild",
        "Makefile",
        "Makefile.am",
        "Makefile.boot",
        "Makefile.frag",
        "Makefile.in",
        "Makefile.inc",
        "Makefile.pc",
        "Makefile.wat",
        "makefile",
        "makefile.sco",
        "mkfile"
      ]
    },
    Mako: {
      type: "programming",
      color: "#7e858d",
      extensions: [".mako", ".mao"]
    },
    Markdown: {
      type: "prose",
      color: "#083fa1",
      extensions: [
        ".md",
        ".livemd",
        ".markdown",
        ".mdown",
        ".mdwn",
        ".mkd",
        ".mkdn",
        ".mkdown",
        ".ronn",
        ".scd",
        ".workbook"
      ],
      filenames: ["contents.lr"]
    },
    Marko: {
      type: "markup",
      color: "#42bff2",
      extensions: [".marko"]
    },
    Mask: {
      type: "markup",
      color: "#f97732",
      extensions: [".mask"]
    },
    "Mathematical Programming System": {
      type: "programming",
      color: "#0530ad",
      extensions: [".mps"]
    },
    "Maven POM": {
      type: "data",
      filenames: ["pom.xml"]
    },
    Max: {
      type: "programming",
      color: "#c4a79c",
      extensions: [".maxpat", ".maxhelp", ".maxproj", ".mxt", ".pat"]
    },
    MeTTa: {
      type: "programming",
      color: "#6a5acd",
      extensions: [".metta"]
    },
    Mercury: {
      type: "programming",
      color: "#ff2b2b",
      extensions: [".m", ".moo"]
    },
    Mermaid: {
      type: "markup",
      color: "#ff3670",
      extensions: [".mmd", ".mermaid"]
    },
    Meson: {
      type: "programming",
      color: "#007800",
      filenames: ["meson.build", "meson_options.txt"]
    },
    Metal: {
      type: "programming",
      color: "#8f14e9",
      extensions: [".metal"]
    },
    "Microsoft Developer Studio Project": {
      type: "data",
      extensions: [".dsp"]
    },
    "Microsoft Visual Studio Solution": {
      type: "data",
      extensions: [".sln"]
    },
    MiniD: {
      type: "programming",
      extensions: [".minid"]
    },
    MiniScript: {
      type: "programming",
      color: "#4b4a56",
      extensions: [".ms"]
    },
    MiniYAML: {
      type: "data",
      color: "#ff1111",
      extensions: [".yaml", ".yml"]
    },
    MiniZinc: {
      type: "programming",
      color: "#06a9e6",
      extensions: [".mzn"]
    },
    "MiniZinc Data": {
      type: "data",
      extensions: [".dzn"]
    },
    Mint: {
      type: "programming",
      color: "#02b046",
      extensions: [".mint"]
    },
    Mirah: {
      type: "programming",
      color: "#c7a938",
      extensions: [".druby", ".duby", ".mirah"]
    },
    Modelica: {
      type: "programming",
      color: "#de1d31",
      extensions: [".mo"]
    },
    "Modula-2": {
      type: "programming",
      color: "#10253f",
      extensions: [".mod"]
    },
    "Modula-3": {
      type: "programming",
      color: "#223388",
      extensions: [".i3", ".ig", ".m3", ".mg"]
    },
    "Module Management System": {
      type: "programming",
      extensions: [".mms", ".mmk"],
      filenames: ["descrip.mmk", "descrip.mms"]
    },
    Mojo: {
      type: "programming",
      color: "#ff4c1f",
      extensions: [".mojo"]
    },
    Monkey: {
      type: "programming",
      extensions: [".monkey", ".monkey2"]
    },
    "Monkey C": {
      type: "programming",
      color: "#8d6747",
      extensions: [".mc"]
    },
    Moocode: {
      type: "programming",
      extensions: [".moo"]
    },
    MoonBit: {
      type: "programming",
      color: "#b92381",
      extensions: [".mbt"]
    },
    MoonScript: {
      type: "programming",
      color: "#ff4585",
      extensions: [".moon"]
    },
    Motoko: {
      type: "programming",
      color: "#fbb03b",
      extensions: [".mo"]
    },
    "Motorola 68K Assembly": {
      type: "programming",
      color: "#005daa",
      extensions: [".asm", ".i", ".inc", ".s", ".x68"]
    },
    Move: {
      type: "programming",
      color: "#4a137a",
      extensions: [".move"]
    },
    Muse: {
      type: "prose",
      extensions: [".muse"]
    },
    Mustache: {
      type: "markup",
      color: "#724b3b",
      extensions: [".mustache"]
    },
    Myghty: {
      type: "programming",
      extensions: [".myt"]
    },
    NASL: {
      type: "programming",
      extensions: [".nasl", ".inc"]
    },
    NCL: {
      type: "programming",
      color: "#28431f",
      extensions: [".ncl"]
    },
    NEON: {
      type: "data",
      extensions: [".neon"]
    },
    NL: {
      type: "data",
      extensions: [".nl"]
    },
    NMODL: {
      type: "programming",
      color: "#00356b",
      extensions: [".mod"]
    },
    "NPM Config": {
      type: "data",
      color: "#cb3837",
      filenames: [".npmrc"]
    },
    NSIS: {
      type: "programming",
      extensions: [".nsi", ".nsh"]
    },
    NWScript: {
      type: "programming",
      color: "#111522",
      extensions: [".nss"]
    },
    Nasal: {
      type: "programming",
      color: "#1d2c4e",
      extensions: [".nas"]
    },
    Nearley: {
      type: "programming",
      color: "#990000",
      extensions: [".ne", ".nearley"]
    },
    Nemerle: {
      type: "programming",
      color: "#3d3c6e",
      extensions: [".n"]
    },
    NetLinx: {
      type: "programming",
      color: "#0aa0ff",
      extensions: [".axs", ".axi"]
    },
    "NetLinx+ERB": {
      type: "programming",
      color: "#747faa",
      extensions: [".axs.erb", ".axi.erb"]
    },
    NetLogo: {
      type: "programming",
      color: "#ff6375",
      extensions: [".nlogo"]
    },
    NewLisp: {
      type: "programming",
      color: "#87aed7",
      extensions: [".nl", ".lisp", ".lsp"]
    },
    Nextflow: {
      type: "programming",
      color: "#3ac486",
      extensions: [".nf"],
      filenames: ["nextflow.config"]
    },
    Nginx: {
      type: "data",
      color: "#009639",
      extensions: [".nginx", ".nginxconf", ".vhost"],
      filenames: ["nginx.conf"]
    },
    Nickel: {
      type: "programming",
      color: "#e0c3fc",
      extensions: [".ncl"]
    },
    Nim: {
      type: "programming",
      color: "#ffc200",
      extensions: [".nim", ".nim.cfg", ".nimble", ".nimrod", ".nims"],
      filenames: ["nim.cfg"]
    },
    Ninja: {
      type: "data",
      extensions: [".ninja"]
    },
    Nit: {
      type: "programming",
      color: "#009917",
      extensions: [".nit"]
    },
    Nix: {
      type: "programming",
      color: "#7e7eff",
      extensions: [".nix"]
    },
    Noir: {
      type: "programming",
      color: "#2f1f49",
      extensions: [".nr"]
    },
    Nu: {
      type: "programming",
      color: "#c9df40",
      extensions: [".nu"],
      filenames: ["Nukefile"]
    },
    NumPy: {
      type: "programming",
      color: "#9c8af9",
      extensions: [".numpy", ".numpyw", ".numsc"]
    },
    Nunjucks: {
      type: "markup",
      color: "#3d8137",
      extensions: [".njk"]
    },
    Nushell: {
      type: "programming",
      color: "#4e9906",
      extensions: [".nu"]
    },
    "OASv2-json": {
      type: "data",
      color: "#85ea2d",
      extensions: [".json"]
    },
    "OASv2-yaml": {
      type: "data",
      color: "#85ea2d",
      extensions: [".yaml", ".yml"]
    },
    "OASv3-json": {
      type: "data",
      color: "#85ea2d",
      extensions: [".json"]
    },
    "OASv3-yaml": {
      type: "data",
      color: "#85ea2d",
      extensions: [".yaml", ".yml"]
    },
    OCaml: {
      type: "programming",
      color: "#ef7a08",
      extensions: [".ml", ".eliom", ".eliomi", ".ml4", ".mli", ".mll", ".mly"]
    },
    "OMNeT++ MSG": {
      type: "programming",
      color: "#a0e0a0",
      extensions: [".msg"]
    },
    "OMNeT++ NED": {
      type: "programming",
      color: "#08607c",
      extensions: [".ned"]
    },
    Oberon: {
      type: "programming",
      extensions: [".ob2"]
    },
    ObjDump: {
      type: "data",
      extensions: [".objdump"]
    },
    "Object Data Instance Notation": {
      type: "data",
      extensions: [".odin"]
    },
    ObjectScript: {
      type: "programming",
      color: "#424893",
      extensions: [".cls"]
    },
    "Objective-C": {
      type: "programming",
      color: "#438eff",
      extensions: [".m", ".h"]
    },
    "Objective-C++": {
      type: "programming",
      color: "#6866fb",
      extensions: [".mm"]
    },
    "Objective-J": {
      type: "programming",
      color: "#ff0c5a",
      extensions: [".j", ".sj"]
    },
    Odin: {
      type: "programming",
      color: "#60affe",
      extensions: [".odin"]
    },
    Omgrofl: {
      type: "programming",
      color: "#cabbff",
      extensions: [".omgrofl"]
    },
    Opa: {
      type: "programming",
      extensions: [".opa"]
    },
    Opal: {
      type: "programming",
      color: "#f7ede0",
      extensions: [".opal"]
    },
    "Open Policy Agent": {
      type: "programming",
      color: "#7d9199",
      extensions: [".rego"]
    },
    "OpenAPI Specification v2": {
      type: "data",
      color: "#85ea2d"
    },
    "OpenAPI Specification v3": {
      type: "data",
      color: "#85ea2d"
    },
    OpenCL: {
      type: "programming",
      color: "#ed2e2d",
      extensions: [".cl", ".opencl"]
    },
    "OpenEdge ABL": {
      type: "programming",
      color: "#5ce600",
      extensions: [".p", ".cls", ".w"]
    },
    OpenQASM: {
      type: "programming",
      color: "#aa70ff",
      extensions: [".qasm"]
    },
    "OpenRC runscript": {
      type: "programming"
    },
    OpenSCAD: {
      type: "programming",
      color: "#e5cd45",
      extensions: [".scad"]
    },
    "OpenStep Property List": {
      type: "data",
      extensions: [".plist", ".glyphs"]
    },
    "OpenType Feature File": {
      type: "data",
      extensions: [".fea"]
    },
    "Option List": {
      type: "data",
      color: "#476732",
      filenames: [".ackrc", ".rspec", ".yardopts", "ackrc", "mocha.opts"]
    },
    Org: {
      type: "prose",
      color: "#77aa99",
      extensions: [".org"]
    },
    OverPy: {
      type: "programming",
      color: "#78b355",
      extensions: [".opy"]
    },
    OverpassQL: {
      type: "programming",
      color: "#cce2aa",
      extensions: [".overpassql"]
    },
    Ox: {
      type: "programming",
      extensions: [".ox", ".oxh", ".oxo"]
    },
    Oxygene: {
      type: "programming",
      color: "#cdd0e3",
      extensions: [".oxygene"]
    },
    Oz: {
      type: "programming",
      color: "#fab738",
      extensions: [".oz"]
    },
    P4: {
      type: "programming",
      color: "#7055b5",
      extensions: [".p4"]
    },
    PDDL: {
      type: "programming",
      color: "#0d00ff",
      extensions: [".pddl"]
    },
    "PEG.js": {
      type: "programming",
      color: "#234d6b",
      extensions: [".pegjs", ".peggy"]
    },
    PHP: {
      type: "programming",
      color: "#4f5d95",
      extensions: [".php", ".aw", ".ctp", ".fcgi", ".inc", ".php3", ".php4", ".php5", ".phps", ".phpt"],
      filenames: [".php", ".php_cs", ".php_cs.dist", "Phakefile"]
    },
    PLSQL: {
      type: "programming",
      color: "#dad8d8",
      extensions: [
        ".pls",
        ".bdy",
        ".ddl",
        ".fnc",
        ".pck",
        ".pkb",
        ".pks",
        ".plb",
        ".plsql",
        ".prc",
        ".spc",
        ".sql",
        ".tpb",
        ".tps",
        ".trg",
        ".vw"
      ]
    },
    PLpgSQL: {
      type: "programming",
      color: "#336790",
      extensions: [".pgsql", ".sql"]
    },
    "POV-Ray SDL": {
      type: "programming",
      color: "#6bac65",
      extensions: [".pov", ".inc"]
    },
    Pact: {
      type: "programming",
      color: "#f7a8b8",
      extensions: [".pact"]
    },
    Pan: {
      type: "programming",
      color: "#cc0000",
      extensions: [".pan"]
    },
    Papyrus: {
      type: "programming",
      color: "#6600cc",
      extensions: [".psc"]
    },
    Parrot: {
      type: "programming",
      color: "#f3ca0a",
      extensions: [".parrot"]
    },
    "Parrot Assembly": {
      type: "programming",
      extensions: [".pasm"]
    },
    "Parrot Internal Representation": {
      type: "programming",
      extensions: [".pir"]
    },
    Pascal: {
      type: "programming",
      color: "#e3f171",
      extensions: [".pas", ".dfm", ".dpr", ".inc", ".lpr", ".pascal", ".pp"]
    },
    Pawn: {
      type: "programming",
      color: "#dbb284",
      extensions: [".pwn", ".inc", ".sma"]
    },
    Pep8: {
      type: "programming",
      color: "#c76f5b",
      extensions: [".pep"]
    },
    Perl: {
      type: "programming",
      color: "#0298c3",
      extensions: [".pl", ".al", ".cgi", ".fcgi", ".perl", ".ph", ".plx", ".pm", ".psgi", ".t"],
      filenames: [".latexmkrc", "Makefile.PL", "Rexfile", "ack", "cpanfile", "latexmkrc"]
    },
    Pic: {
      type: "markup",
      extensions: [".pic", ".chem"]
    },
    Pickle: {
      type: "data",
      extensions: [".pkl"]
    },
    PicoLisp: {
      type: "programming",
      color: "#6067af",
      extensions: [".l"]
    },
    PigLatin: {
      type: "programming",
      color: "#fcd7de",
      extensions: [".pig"]
    },
    Pike: {
      type: "programming",
      color: "#005390",
      extensions: [".pike", ".pmod"]
    },
    "Pip Requirements": {
      type: "data",
      color: "#ffd343",
      filenames: ["dev-requirements.txt", "requirements-dev.txt", "requirements.lock.txt", "requirements.txt"]
    },
    Pkl: {
      type: "programming",
      color: "#6b9543",
      extensions: [".pkl"]
    },
    PlantUML: {
      type: "data",
      color: "#fbbd16",
      extensions: [".puml", ".iuml", ".plantuml"]
    },
    Pod: {
      type: "prose",
      extensions: [".pod"]
    },
    "Pod 6": {
      type: "prose",
      extensions: [".pod", ".pod6"]
    },
    PogoScript: {
      type: "programming",
      color: "#d80074",
      extensions: [".pogo"]
    },
    Polar: {
      type: "programming",
      color: "#ae81ff",
      extensions: [".polar"]
    },
    Pony: {
      type: "programming",
      extensions: [".pony"]
    },
    Portugol: {
      type: "programming",
      color: "#f8bd00",
      extensions: [".por"]
    },
    PostCSS: {
      type: "markup",
      color: "#dc3a0c",
      extensions: [".pcss", ".postcss"]
    },
    PostScript: {
      type: "markup",
      color: "#da291c",
      extensions: [".ps", ".eps", ".epsi", ".pfa"]
    },
    "Power Query": {
      type: "programming",
      color: "#d38e0d",
      extensions: [".pq"]
    },
    PowerBuilder: {
      type: "programming",
      color: "#8f0f8d",
      extensions: [".pbt", ".sra", ".sru", ".srw"]
    },
    PowerShell: {
      type: "programming",
      color: "#012456",
      extensions: [".ps1", ".psd1", ".psm1"]
    },
    Praat: {
      type: "programming",
      color: "#c8506d",
      extensions: [".praat"]
    },
    Prisma: {
      type: "data",
      color: "#0c344b",
      extensions: [".prisma"]
    },
    "Pro*C": {
      type: "programming",
      color: "#bb8368",
      extensions: [".pc"]
    },
    Processing: {
      type: "programming",
      color: "#0096d8",
      extensions: [".pde"]
    },
    Procfile: {
      type: "programming",
      color: "#3b2f63",
      filenames: ["Procfile"]
    },
    Proguard: {
      type: "data",
      extensions: [".pro"]
    },
    Prolog: {
      type: "programming",
      color: "#74283c",
      extensions: [".pl", ".plt", ".pro", ".prolog", ".yap"]
    },
    Promela: {
      type: "programming",
      color: "#de0000",
      extensions: [".pml"]
    },
    "Propeller Spin": {
      type: "programming",
      color: "#7fa2a7",
      extensions: [".spin"]
    },
    "Protocol Buffer": {
      type: "data",
      extensions: [".proto"]
    },
    "Protocol Buffer Text Format": {
      type: "data",
      extensions: [".textproto", ".pbt", ".pbtxt", ".txtpb"]
    },
    "Public Key": {
      type: "data",
      extensions: [".asc", ".pub"]
    },
    Pug: {
      type: "markup",
      color: "#a86454",
      extensions: [".jade", ".pug"]
    },
    Puppet: {
      type: "programming",
      color: "#302b6d",
      extensions: [".pp"],
      filenames: ["Modulefile"]
    },
    "Pure Data": {
      type: "data",
      extensions: [".pd"]
    },
    PureBasic: {
      type: "programming",
      color: "#5a6986",
      extensions: [".pb", ".pbi"]
    },
    PureScript: {
      type: "programming",
      color: "#1d222d",
      extensions: [".purs"]
    },
    Pyret: {
      type: "programming",
      color: "#ee1e10",
      extensions: [".arr"]
    },
    Python: {
      type: "programming",
      color: "#3572a5",
      extensions: [
        ".py",
        ".cgi",
        ".fcgi",
        ".gyp",
        ".gypi",
        ".lmi",
        ".py3",
        ".pyde",
        ".pyi",
        ".pyp",
        ".pyt",
        ".pyw",
        ".rpy",
        ".spec",
        ".tac",
        ".wsgi",
        ".xpy"
      ],
      filenames: [".gclient", "DEPS", "SConscript", "SConstruct", "wscript"]
    },
    "Python console": {
      type: "programming",
      color: "#3572a5"
    },
    "Python traceback": {
      type: "data",
      color: "#3572a5",
      extensions: [".pytb"]
    },
    "Q#": {
      type: "programming",
      color: "#fed659",
      extensions: [".qs"]
    },
    QML: {
      type: "programming",
      color: "#44a51c",
      extensions: [".qml", ".qbs"]
    },
    QMake: {
      type: "programming",
      extensions: [".pro", ".pri"]
    },
    "Qt Script": {
      type: "programming",
      color: "#00b841",
      extensions: [".qs"],
      filenames: ["installscript.qs", "toolchain_installscript.qs"]
    },
    Quake: {
      type: "programming",
      color: "#882233",
      filenames: ["m3makefile", "m3overrides"]
    },
    QuakeC: {
      type: "programming",
      color: "#975777",
      extensions: [".qc"]
    },
    "Quartus Simulation IP": {
      type: "data",
      color: "#58c42e",
      extensions: [".sip"]
    },
    QuickBASIC: {
      type: "programming",
      color: "#008080",
      extensions: [".bas", ".bi"]
    },
    Quint: {
      type: "programming",
      color: "#9d6ce5",
      extensions: [".qnt"]
    },
    R: {
      type: "programming",
      color: "#198ce7",
      extensions: [".r", ".rd", ".rhistory", ".rsx"],
      filenames: [".Rapp.history", ".Rhistory", ".Rprofile", "expr-dist"]
    },
    RAML: {
      type: "markup",
      color: "#77d9fb",
      extensions: [".raml"]
    },
    RAScript: {
      type: "programming",
      color: "#2c97fa",
      extensions: [".rascript"]
    },
    RBS: {
      type: "data",
      color: "#701516",
      extensions: [".rbs"]
    },
    RDoc: {
      type: "prose",
      color: "#701516",
      extensions: [".rdoc"]
    },
    REALbasic: {
      type: "programming",
      extensions: [".rbbas", ".rbfrm", ".rbmnu", ".rbres", ".rbtbar", ".rbuistate"]
    },
    REXX: {
      type: "programming",
      color: "#d90e09",
      extensions: [".rexx", ".pprx", ".rex"]
    },
    RMarkdown: {
      type: "prose",
      color: "#198ce7",
      extensions: [".qmd", ".rmd"]
    },
    RON: {
      type: "data",
      color: "#a62c00",
      extensions: [".ron"]
    },
    "ROS Interface": {
      type: "data",
      color: "#22314e",
      extensions: [".msg", ".action", ".srv"]
    },
    RPC: {
      type: "programming",
      extensions: [".x"]
    },
    RPGLE: {
      type: "programming",
      color: "#2bde21",
      extensions: [".rpgle", ".sqlrpgle"]
    },
    "RPM Spec": {
      type: "data",
      extensions: [".spec"]
    },
    RUNOFF: {
      type: "markup",
      color: "#665a4e",
      extensions: [".rnh", ".rno"]
    },
    Racket: {
      type: "programming",
      color: "#3c5caa",
      extensions: [".rkt", ".rktd", ".rktl", ".scrbl"]
    },
    Ragel: {
      type: "programming",
      color: "#9d5200",
      extensions: [".rl"]
    },
    Raku: {
      type: "programming",
      color: "#0000fb",
      extensions: [
        ".6pl",
        ".6pm",
        ".nqp",
        ".p6",
        ".p6l",
        ".p6m",
        ".pl",
        ".pl6",
        ".pm",
        ".pm6",
        ".raku",
        ".rakumod",
        ".t"
      ]
    },
    Rascal: {
      type: "programming",
      color: "#fffaa0",
      extensions: [".rsc"]
    },
    "Raw token data": {
      type: "data",
      extensions: [".raw"]
    },
    ReScript: {
      type: "programming",
      color: "#ed5051",
      extensions: [".res", ".resi"]
    },
    "Readline Config": {
      type: "data",
      filenames: [".inputrc", "inputrc"]
    },
    Reason: {
      type: "programming",
      color: "#ff5847",
      extensions: [".re", ".rei"]
    },
    ReasonLIGO: {
      type: "programming",
      color: "#ff5847",
      extensions: [".religo"]
    },
    Rebol: {
      type: "programming",
      color: "#358a5b",
      extensions: [".reb", ".r", ".r2", ".r3", ".rebol"]
    },
    "Record Jar": {
      type: "data",
      color: "#0673ba",
      filenames: ["language-subtag-registry.txt"]
    },
    Red: {
      type: "programming",
      color: "#f50000",
      extensions: [".red", ".reds"]
    },
    Redcode: {
      type: "programming",
      extensions: [".cw"]
    },
    "Redirect Rules": {
      type: "data",
      filenames: ["_redirects"]
    },
    Redscript: {
      type: "programming",
      color: "#f44336",
      extensions: [".reds"]
    },
    "Regular Expression": {
      type: "data",
      color: "#009a00",
      extensions: [".regexp", ".regex"]
    },
    "Ren'Py": {
      type: "programming",
      color: "#ff7f7f",
      extensions: [".rpy"]
    },
    RenderScript: {
      type: "programming",
      extensions: [".rs", ".rsh"]
    },
    Rez: {
      type: "programming",
      color: "#ffdab3",
      extensions: [".r"]
    },
    Rhai: {
      type: "programming",
      color: "#fba63b",
      extensions: [".rhai"]
    },
    "Rich Text Format": {
      type: "markup",
      extensions: [".rtf"]
    },
    Ring: {
      type: "programming",
      color: "#2d54cb",
      extensions: [".ring"]
    },
    Riot: {
      type: "markup",
      color: "#a71e49",
      extensions: [".riot"]
    },
    RobotFramework: {
      type: "programming",
      color: "#00c0b5",
      extensions: [".robot", ".resource"]
    },
    "Robots Exclusion Rules": {
      type: "data",
      filenames: ["robots.txt"]
    },
    Roc: {
      type: "programming",
      color: "#7c38f5",
      extensions: [".roc"]
    },
    "Rocq Prover": {
      type: "programming",
      color: "#d0b68c",
      extensions: [".v", ".coq"]
    },
    Roff: {
      type: "markup",
      color: "#ecdebe",
      extensions: [
        ".roff",
        ".1",
        ".1in",
        ".1m",
        ".1x",
        ".2",
        ".3",
        ".3in",
        ".3m",
        ".3p",
        ".3pm",
        ".3qt",
        ".3x",
        ".4",
        ".5",
        ".6",
        ".7",
        ".8",
        ".9",
        ".l",
        ".man",
        ".mdoc",
        ".me",
        ".ms",
        ".n",
        ".nr",
        ".rno",
        ".tmac"
      ],
      filenames: ["eqnrc", "mmn", "mmt", "troffrc", "troffrc-end"]
    },
    "Roff Manpage": {
      type: "markup",
      color: "#ecdebe",
      extensions: [
        ".1",
        ".1in",
        ".1m",
        ".1x",
        ".2",
        ".3",
        ".3in",
        ".3m",
        ".3p",
        ".3pm",
        ".3qt",
        ".3x",
        ".4",
        ".5",
        ".6",
        ".7",
        ".8",
        ".9",
        ".man",
        ".mdoc"
      ]
    },
    Rouge: {
      type: "programming",
      color: "#cc0088",
      extensions: [".rg"]
    },
    "RouterOS Script": {
      type: "programming",
      color: "#de3941",
      extensions: [".rsc"]
    },
    Ruby: {
      type: "programming",
      color: "#701516",
      extensions: [
        ".rb",
        ".builder",
        ".eye",
        ".fcgi",
        ".gemspec",
        ".god",
        ".jbuilder",
        ".mspec",
        ".pluginspec",
        ".podspec",
        ".prawn",
        ".rabl",
        ".rake",
        ".rbi",
        ".rbuild",
        ".rbw",
        ".rbx",
        ".ru",
        ".ruby",
        ".spec",
        ".thor",
        ".watchr"
      ],
      filenames: [
        ".irbrc",
        ".pryrc",
        ".simplecov",
        "Appraisals",
        "Berksfile",
        "Brewfile",
        "Buildfile",
        "Capfile",
        "Dangerfile",
        "Deliverfile",
        "Fastfile",
        "Gemfile",
        "Guardfile",
        "Jarfile",
        "Mavenfile",
        "Podfile",
        "Puppetfile",
        "Rakefile",
        "Snapfile",
        "Steepfile",
        "Thorfile",
        "Vagrantfile",
        "buildfile"
      ]
    },
    Rust: {
      type: "programming",
      color: "#dea584",
      extensions: [".rs", ".rs.in"]
    },
    SAS: {
      type: "programming",
      color: "#b34936",
      extensions: [".sas"]
    },
    SCSS: {
      type: "markup",
      color: "#c6538c",
      extensions: [".scss"]
    },
    "SELinux Policy": {
      type: "data",
      extensions: [".te"],
      filenames: ["file_contexts", "genfs_contexts", "initial_sids", "port_contexts", "security_classes"]
    },
    SIP: {
      type: "programming",
      color: "#4e8d83",
      extensions: [".sip"]
    },
    SMT: {
      type: "programming",
      extensions: [".smt2", ".smt", ".z3"]
    },
    SPARQL: {
      type: "data",
      color: "#0c4597",
      extensions: [".sparql", ".rq"]
    },
    SQF: {
      type: "programming",
      color: "#3f3f3f",
      extensions: [".sqf", ".hqf"]
    },
    SQL: {
      type: "data",
      color: "#e38c00",
      extensions: [".sql", ".ddl", ".inc", ".mysql", ".prc", ".tab", ".udf", ".viw"]
    },
    SQLPL: {
      type: "programming",
      color: "#e38c00",
      extensions: [".sql", ".db2"]
    },
    "SRecode Template": {
      type: "markup",
      color: "#348a34",
      extensions: [".srt"]
    },
    "SSH Config": {
      type: "data",
      filenames: ["ssh-config", "ssh_config", "sshconfig", "sshconfig.snip", "sshd-config", "sshd_config"]
    },
    STAR: {
      type: "data",
      extensions: [".star"]
    },
    STL: {
      type: "data",
      color: "#373b5e",
      extensions: [".stl"]
    },
    STON: {
      type: "data",
      extensions: [".ston"]
    },
    SVG: {
      type: "data",
      color: "#ff9900",
      extensions: [".svg"]
    },
    SWIG: {
      type: "programming",
      extensions: [".i", ".swg", ".swig"]
    },
    Sage: {
      type: "programming",
      extensions: [".sage", ".sagews"]
    },
    Sail: {
      type: "programming",
      color: "#259dd5",
      extensions: [".sail"]
    },
    Salt: {
      type: "programming",
      color: "#57bcad",
      extensions: [".sls"]
    },
    Sass: {
      type: "markup",
      color: "#a53b70",
      extensions: [".sass"]
    },
    Scala: {
      type: "programming",
      color: "#c22d40",
      extensions: [".scala", ".kojo", ".sbt", ".sc"]
    },
    Scaml: {
      type: "markup",
      color: "#bd181a",
      extensions: [".scaml"]
    },
    Scenic: {
      type: "programming",
      color: "#fdc700",
      extensions: [".scenic"]
    },
    Scheme: {
      type: "programming",
      color: "#1e4aec",
      extensions: [".scm", ".sch", ".sld", ".sls", ".sps", ".ss"]
    },
    Scilab: {
      type: "programming",
      color: "#ca0f21",
      extensions: [".sci", ".sce", ".tst"]
    },
    Self: {
      type: "programming",
      color: "#0579aa",
      extensions: [".self"]
    },
    ShaderLab: {
      type: "programming",
      color: "#222c37",
      extensions: [".shader"]
    },
    Shell: {
      type: "programming",
      color: "#89e051",
      extensions: [
        ".sh",
        ".bash",
        ".bats",
        ".cgi",
        ".command",
        ".fcgi",
        ".ksh",
        ".pacscript",
        ".sbatch",
        ".sh.in",
        ".slurm",
        ".tmux",
        ".tool",
        ".trigger",
        ".zsh",
        ".zsh-theme"
      ],
      filenames: [
        ".bash_aliases",
        ".bash_functions",
        ".bash_history",
        ".bash_logout",
        ".bash_profile",
        ".bashrc",
        ".cshrc",
        ".envrc",
        ".flaskenv",
        ".kshrc",
        ".login",
        ".profile",
        ".tmux.conf",
        ".xinitrc",
        ".xsession",
        ".zlogin",
        ".zlogout",
        ".zprofile",
        ".zshenv",
        ".zshrc",
        "9fs",
        "PKGBUILD",
        "bash_aliases",
        "bash_logout",
        "bash_profile",
        "bashrc",
        "cshrc",
        "gradlew",
        "kshrc",
        "login",
        "man",
        "mvnw",
        "profile",
        "tmux.conf",
        "xinitrc",
        "xsession",
        "zlogin",
        "zlogout",
        "zprofile",
        "zshenv",
        "zshrc"
      ]
    },
    "ShellCheck Config": {
      type: "data",
      color: "#cecfcb",
      filenames: [".shellcheckrc"]
    },
    ShellSession: {
      type: "programming",
      extensions: [".sh-session"]
    },
    Shen: {
      type: "programming",
      color: "#120f14",
      extensions: [".shen"]
    },
    Sieve: {
      type: "programming",
      extensions: [".sieve"]
    },
    "Simple File Verification": {
      type: "data",
      color: "#c9bfed",
      extensions: [".sfv"]
    },
    Singularity: {
      type: "programming",
      color: "#64e6ad",
      filenames: ["Singularity"]
    },
    Slang: {
      type: "programming",
      color: "#1fbec9",
      extensions: [".slang"]
    },
    Slash: {
      type: "programming",
      color: "#007eff",
      extensions: [".sl"]
    },
    Slice: {
      type: "programming",
      color: "#003fa2",
      extensions: [".ice"]
    },
    Slim: {
      type: "markup",
      color: "#2b2b2b",
      extensions: [".slim"]
    },
    Slint: {
      type: "markup",
      color: "#2379f4",
      extensions: [".slint"]
    },
    SmPL: {
      type: "programming",
      color: "#c94949",
      extensions: [".cocci"]
    },
    Smali: {
      type: "programming",
      extensions: [".smali"]
    },
    Smalltalk: {
      type: "programming",
      color: "#596706",
      extensions: [".st", ".cs"]
    },
    Smarty: {
      type: "programming",
      color: "#f0c040",
      extensions: [".tpl"]
    },
    Smithy: {
      type: "programming",
      color: "#c44536",
      extensions: [".smithy"]
    },
    Snakemake: {
      type: "programming",
      color: "#419179",
      extensions: [".smk", ".snakefile"],
      filenames: ["Snakefile"]
    },
    Solidity: {
      type: "programming",
      color: "#aa6746",
      extensions: [".sol"]
    },
    Soong: {
      type: "data",
      filenames: ["Android.bp"]
    },
    SourcePawn: {
      type: "programming",
      color: "#f69e1d",
      extensions: [".sp", ".inc"]
    },
    "SpiceDB Schema": {
      type: "data",
      color: "#a5318a",
      extensions: [".zed"]
    },
    "Spline Font Database": {
      type: "data",
      extensions: [".sfd"]
    },
    Squirrel: {
      type: "programming",
      color: "#800000",
      extensions: [".nut"]
    },
    Stan: {
      type: "programming",
      color: "#b2011d",
      extensions: [".stan"]
    },
    "Standard ML": {
      type: "programming",
      color: "#dc566d",
      extensions: [".ml", ".fun", ".sig", ".sml"]
    },
    Starlark: {
      type: "programming",
      color: "#76d275",
      extensions: [".bzl", ".star"],
      filenames: [
        "BUCK",
        "BUILD",
        "BUILD.bazel",
        "MODULE.bazel",
        "Tiltfile",
        "WORKSPACE",
        "WORKSPACE.bazel",
        "WORKSPACE.bzlmod"
      ]
    },
    Stata: {
      type: "programming",
      color: "#1a5f91",
      extensions: [".do", ".ado", ".doh", ".ihlp", ".mata", ".matah", ".sthlp"]
    },
    StringTemplate: {
      type: "markup",
      color: "#3fb34f",
      extensions: [".st"]
    },
    Stylus: {
      type: "markup",
      color: "#ff6347",
      extensions: [".styl"]
    },
    "SubRip Text": {
      type: "data",
      color: "#9e0101",
      extensions: [".srt"]
    },
    SugarSS: {
      type: "markup",
      color: "#2fcc9f",
      extensions: [".sss"]
    },
    SuperCollider: {
      type: "programming",
      color: "#46390b",
      extensions: [".sc", ".scd"]
    },
    SurrealQL: {
      type: "programming",
      color: "#ff00a0",
      extensions: [".surql"]
    },
    "Survex data": {
      type: "data",
      color: "#ffcc99",
      extensions: [".svx"]
    },
    Svelte: {
      type: "markup",
      color: "#ff3e00",
      extensions: [".svelte"]
    },
    Sway: {
      type: "programming",
      color: "#00f58c",
      extensions: [".sw"]
    },
    Sweave: {
      type: "prose",
      color: "#198ce7",
      extensions: [".rnw"]
    },
    Swift: {
      type: "programming",
      color: "#f05138",
      extensions: [".swift"]
    },
    SystemVerilog: {
      type: "programming",
      color: "#dae1c2",
      extensions: [".sv", ".svh", ".vh"]
    },
    "TI Program": {
      type: "programming",
      color: "#a0aa87",
      extensions: [".8xp", ".8xp.txt"]
    },
    "TL-Verilog": {
      type: "programming",
      color: "#c40023",
      extensions: [".tlv"]
    },
    TLA: {
      type: "programming",
      color: "#4b0079",
      extensions: [".tla"]
    },
    TMDL: {
      type: "data",
      color: "#f0c913",
      extensions: [".tmdl"]
    },
    TOML: {
      type: "data",
      color: "#9c4221",
      extensions: [".toml", ".toml.example"],
      filenames: [
        "Cargo.lock",
        "Cargo.toml.orig",
        "Gopkg.lock",
        "Pipfile",
        "mise.local.lock",
        "mise.lock",
        "pdm.lock",
        "poetry.lock",
        "uv.lock"
      ]
    },
    "TSPLIB data": {
      type: "data",
      extensions: [".tsp"]
    },
    TSQL: {
      type: "programming",
      color: "#e38c00",
      extensions: [".sql"]
    },
    TSV: {
      type: "data",
      color: "#237346",
      extensions: [".tsv", ".vcf"]
    },
    TSX: {
      type: "programming",
      color: "#3178c6",
      extensions: [".tsx"]
    },
    TXL: {
      type: "programming",
      color: "#0178b8",
      extensions: [".txl"]
    },
    Tact: {
      type: "programming",
      color: "#48b5ff",
      extensions: [".tact"]
    },
    Talon: {
      type: "programming",
      color: "#333333",
      extensions: [".talon"]
    },
    Tape: {
      type: "programming",
      extensions: [".tape"]
    },
    Tcl: {
      type: "programming",
      color: "#e4cc98",
      extensions: [".tcl", ".adp", ".sdc", ".tcl.in", ".tm", ".xdc"],
      filenames: ["owh", "starfield"]
    },
    Tcsh: {
      type: "programming",
      extensions: [".tcsh", ".csh"]
    },
    TeX: {
      type: "markup",
      color: "#3d6117",
      extensions: [
        ".tex",
        ".aux",
        ".bbx",
        ".cbx",
        ".cls",
        ".dtx",
        ".ins",
        ".lbx",
        ".ltx",
        ".mkii",
        ".mkiv",
        ".mkvi",
        ".sty",
        ".toc"
      ]
    },
    Tea: {
      type: "markup",
      extensions: [".tea"]
    },
    Teal: {
      type: "programming",
      color: "#00b1bc",
      extensions: [".tl"]
    },
    Terra: {
      type: "programming",
      color: "#00004c",
      extensions: [".t"]
    },
    "Terraform Template": {
      type: "markup",
      color: "#7b42bb",
      extensions: [".tftpl"]
    },
    Texinfo: {
      type: "prose",
      extensions: [".texinfo", ".texi", ".txi"]
    },
    Text: {
      type: "prose",
      extensions: [".txt", ".fr", ".nb", ".ncl", ".no"],
      filenames: [
        "CITATION",
        "CITATIONS",
        "COPYING",
        "COPYING.regex",
        "COPYRIGHT.regex",
        "FONTLOG",
        "INSTALL",
        "INSTALL.mysql",
        "LICENSE",
        "LICENSE.mysql",
        "NEWS",
        "README.me",
        "README.mysql",
        "README.nss",
        "README.pc",
        "click.me",
        "delete.me",
        "keep.me",
        "package.mask",
        "package.use.mask",
        "package.use.stable.mask",
        "read.me",
        "readme.1st",
        "test.me",
        "use.mask",
        "use.stable.mask"
      ]
    },
    TextGrid: {
      type: "data",
      color: "#c8506d",
      extensions: [".TextGrid"]
    },
    "TextMate Properties": {
      type: "data",
      color: "#df66e4",
      filenames: [".tm_properties"]
    },
    Textile: {
      type: "prose",
      color: "#ffe7ac",
      extensions: [".textile"]
    },
    Thrift: {
      type: "programming",
      color: "#d12127",
      extensions: [".thrift"]
    },
    Toit: {
      type: "programming",
      color: "#c2c9fb",
      extensions: [".toit"]
    },
    Tolk: {
      type: "programming",
      color: "#30a1f5",
      extensions: [".tolk"]
    },
    "Tor Config": {
      type: "data",
      color: "#59316b",
      filenames: ["torrc"]
    },
    "Tree-sitter Query": {
      type: "programming",
      color: "#8ea64c",
      extensions: [".scm"]
    },
    Turing: {
      type: "programming",
      color: "#cf142b",
      extensions: [".t", ".tu"]
    },
    Turtle: {
      type: "data",
      extensions: [".ttl"]
    },
    Twig: {
      type: "markup",
      color: "#c1d026",
      extensions: [".twig"]
    },
    "Type Language": {
      type: "data",
      extensions: [".tl"]
    },
    TypeScript: {
      type: "programming",
      color: "#3178c6",
      extensions: [".ts", ".cts", ".mts"]
    },
    TypeSpec: {
      type: "programming",
      color: "#4a3665",
      extensions: [".tsp"]
    },
    Typst: {
      type: "programming",
      color: "#239dad",
      extensions: [".typ"]
    },
    "Unified Parallel C": {
      type: "programming",
      color: "#4e3617",
      extensions: [".upc"]
    },
    "Unity3D Asset": {
      type: "data",
      color: "#222c37",
      extensions: [".anim", ".asset", ".mask", ".mat", ".meta", ".prefab", ".unity"]
    },
    "Unix Assembly": {
      type: "programming",
      extensions: [".s", ".ms"]
    },
    Uno: {
      type: "programming",
      color: "#9933cc",
      extensions: [".uno"]
    },
    UnrealScript: {
      type: "programming",
      color: "#a54c4d",
      extensions: [".uc"]
    },
    "Untyped Plutus Core": {
      type: "programming",
      color: "#36adbd",
      extensions: [".uplc"]
    },
    UrWeb: {
      type: "programming",
      color: "#ccccee",
      extensions: [".ur", ".urs"]
    },
    V: {
      type: "programming",
      color: "#4f87c4",
      extensions: [".v"]
    },
    VBA: {
      type: "programming",
      color: "#867db1",
      extensions: [".bas", ".cls", ".frm", ".vba"]
    },
    VBScript: {
      type: "programming",
      color: "#15dcdc",
      extensions: [".vbs"]
    },
    VCL: {
      type: "programming",
      color: "#148aa8",
      extensions: [".vcl"]
    },
    VHDL: {
      type: "programming",
      color: "#adb2cb",
      extensions: [".vhdl", ".vhd", ".vhf", ".vhi", ".vho", ".vhs", ".vht", ".vhw"]
    },
    Vala: {
      type: "programming",
      color: "#a56de2",
      extensions: [".vala", ".vapi"]
    },
    "Valve Data Format": {
      type: "data",
      color: "#f26025",
      extensions: [".vdf", ".vmf"]
    },
    "Velocity Template Language": {
      type: "markup",
      color: "#507cff",
      extensions: [".vtl"]
    },
    Vento: {
      type: "markup",
      color: "#ff0080",
      extensions: [".vto"]
    },
    Verilog: {
      type: "programming",
      color: "#b2b7f8",
      extensions: [".v", ".veo"]
    },
    Verse: {
      type: "programming",
      color: "#518ef8",
      extensions: [".verse"]
    },
    "Vespa Schema Definition": {
      type: "data",
      color: "#61d790",
      extensions: [".sd"]
    },
    "Vim Help File": {
      type: "prose",
      color: "#199f4b",
      extensions: [".txt"]
    },
    "Vim Snippet": {
      type: "markup",
      color: "#199f4b",
      extensions: [".snip", ".snippet", ".snippets"]
    },
    "Vim script": {
      type: "programming",
      color: "#199f4b",
      extensions: [".vim", ".vba", ".vimrc", ".vmb"],
      filenames: [".exrc", ".gvimrc", ".nvimrc", ".vimrc", "_vimrc", "gvimrc", "nvimrc", "vimrc"]
    },
    "Visual Basic .NET": {
      type: "programming",
      color: "#945db7",
      extensions: [".vb", ".vbhtml"]
    },
    "Visual Basic 6.0": {
      type: "programming",
      color: "#2c6353",
      extensions: [".bas", ".cls", ".ctl", ".Dsr", ".frm"]
    },
    Volt: {
      type: "programming",
      color: "#1f1f1f",
      extensions: [".volt"]
    },
    Vue: {
      type: "markup",
      color: "#41b883",
      extensions: [".vue"]
    },
    Vyper: {
      type: "programming",
      color: "#9f4cf2",
      extensions: [".vy"]
    },
    WDL: {
      type: "programming",
      color: "#42f1f4",
      extensions: [".wdl"]
    },
    WGSL: {
      type: "programming",
      color: "#1a5e9a",
      extensions: [".wgsl"]
    },
    "Wavefront Material": {
      type: "data",
      extensions: [".mtl"]
    },
    "Wavefront Object": {
      type: "data",
      extensions: [".obj"]
    },
    "Web Ontology Language": {
      type: "data",
      color: "#5b70bd",
      extensions: [".owl"]
    },
    WebAssembly: {
      type: "programming",
      color: "#04133b",
      extensions: [".wast", ".wat"]
    },
    "WebAssembly Interface Type": {
      type: "data",
      color: "#6250e7",
      extensions: [".wit"]
    },
    WebIDL: {
      type: "programming",
      extensions: [".webidl"]
    },
    WebVTT: {
      type: "data",
      extensions: [".vtt"]
    },
    "Wget Config": {
      type: "data",
      filenames: [".wgetrc"]
    },
    Whiley: {
      type: "programming",
      color: "#d5c397",
      extensions: [".whiley"]
    },
    Wikitext: {
      type: "prose",
      color: "#fc5757",
      extensions: [".mediawiki", ".wiki", ".wikitext"]
    },
    "Win32 Message File": {
      type: "data",
      extensions: [".mc"]
    },
    "Windows Registry Entries": {
      type: "data",
      color: "#52d5ff",
      extensions: [".reg"]
    },
    "Witcher Script": {
      type: "programming",
      color: "#ff0000",
      extensions: [".ws"]
    },
    "Wolfram Language": {
      type: "programming",
      color: "#dd1100",
      extensions: [".mathematica", ".cdf", ".m", ".ma", ".mt", ".nb", ".nbp", ".wl", ".wls", ".wlt"]
    },
    Wollok: {
      type: "programming",
      color: "#a23738",
      extensions: [".wlk"]
    },
    "World of Warcraft Addon Data": {
      type: "data",
      color: "#f7e43f",
      extensions: [".toc"]
    },
    Wren: {
      type: "programming",
      color: "#383838",
      extensions: [".wren"]
    },
    "X BitMap": {
      type: "data",
      extensions: [".xbm"]
    },
    "X Font Directory Index": {
      type: "data",
      filenames: ["encodings.dir", "fonts.alias", "fonts.dir", "fonts.scale"]
    },
    "X PixMap": {
      type: "data",
      extensions: [".xpm", ".pm"]
    },
    X10: {
      type: "programming",
      color: "#4b6bef",
      extensions: [".x10"]
    },
    XC: {
      type: "programming",
      color: "#99da07",
      extensions: [".xc"]
    },
    XCompose: {
      type: "data",
      filenames: [".XCompose", "XCompose", "xcompose"]
    },
    XML: {
      type: "data",
      color: "#0060ac",
      extensions: [
        ".xml",
        ".adml",
        ".admx",
        ".ant",
        ".axaml",
        ".axml",
        ".builds",
        ".ccproj",
        ".ccxml",
        ".clixml",
        ".cproject",
        ".cscfg",
        ".csdef",
        ".csl",
        ".csproj",
        ".ct",
        ".depproj",
        ".dita",
        ".ditamap",
        ".ditaval",
        ".dll.config",
        ".dotsettings",
        ".filters",
        ".fsproj",
        ".fxml",
        ".glade",
        ".gml",
        ".gmx",
        ".gpx",
        ".grxml",
        ".gst",
        ".hzp",
        ".icls",
        ".iml",
        ".ivy",
        ".jelly",
        ".jsproj",
        ".kml",
        ".launch",
        ".mdpolicy",
        ".meta4",
        ".mjml",
        ".mm",
        ".mod",
        ".mojo",
        ".mxml",
        ".natvis",
        ".ncl",
        ".ndproj",
        ".nproj",
        ".nuspec",
        ".odd",
        ".osm",
        ".pkgproj",
        ".pluginspec",
        ".proj",
        ".props",
        ".ps1xml",
        ".psc1",
        ".pt",
        ".pubxml",
        ".qhelp",
        ".rbxmx",
        ".rdf",
        ".res",
        ".resx",
        ".rs",
        ".rss",
        ".sch",
        ".scxml",
        ".sfproj",
        ".shproj",
        ".slnx",
        ".srdf",
        ".storyboard",
        ".sublime-snippet",
        ".sw",
        ".targets",
        ".tml",
        ".ts",
        ".tsx",
        ".typ",
        ".ui",
        ".urdf",
        ".ux",
        ".vbproj",
        ".vcxproj",
        ".vsixmanifest",
        ".vssettings",
        ".vstemplate",
        ".vxml",
        ".wixproj",
        ".workflow",
        ".wsdl",
        ".wsf",
        ".wxi",
        ".wxl",
        ".wxs",
        ".x3d",
        ".xacro",
        ".xaml",
        ".xib",
        ".xlf",
        ".xliff",
        ".xmi",
        ".xml.dist",
        ".xmp",
        ".xproj",
        ".xsd",
        ".xspec",
        ".xul",
        ".zcml"
      ],
      filenames: [
        ".classpath",
        ".cproject",
        ".project",
        "App.config",
        "NuGet.config",
        "Settings.StyleCop",
        "Web.Debug.config",
        "Web.Release.config",
        "Web.config",
        "packages.config"
      ]
    },
    "XML Property List": {
      type: "data",
      color: "#0060ac",
      extensions: [".plist", ".stTheme", ".tmCommand", ".tmLanguage", ".tmPreferences", ".tmSnippet", ".tmTheme"]
    },
    XPages: {
      type: "data",
      extensions: [".xsp-config", ".xsp.metadata"]
    },
    XProc: {
      type: "programming",
      extensions: [".xpl", ".xproc"]
    },
    XQuery: {
      type: "programming",
      color: "#5232e7",
      extensions: [".xquery", ".xq", ".xql", ".xqm", ".xqy"]
    },
    XS: {
      type: "programming",
      extensions: [".xs"]
    },
    XSLT: {
      type: "programming",
      color: "#eb8ceb",
      extensions: [".xslt", ".xsl"]
    },
    Xmake: {
      type: "programming",
      color: "#22a079",
      filenames: ["xmake.lua"]
    },
    Xojo: {
      type: "programming",
      color: "#81bd41",
      extensions: [".xojo_code", ".xojo_menu", ".xojo_report", ".xojo_script", ".xojo_toolbar", ".xojo_window"]
    },
    Xonsh: {
      type: "programming",
      color: "#285eef",
      extensions: [".xsh"]
    },
    Xtend: {
      type: "programming",
      color: "#24255d",
      extensions: [".xtend"]
    },
    YAML: {
      type: "data",
      color: "#cb171e",
      extensions: [
        ".yml",
        ".mir",
        ".reek",
        ".rviz",
        ".sublime-syntax",
        ".syntax",
        ".yaml",
        ".yaml-tmlanguage",
        ".yaml.sed",
        ".yml.mysql"
      ],
      filenames: [
        ".clang-format",
        ".clang-tidy",
        ".clangd",
        ".eslintrc",
        ".gemrc",
        ".releaserc",
        "CITATION.cff",
        "glide.lock",
        "pixi.lock",
        "yarn.lock"
      ]
    },
    YANG: {
      type: "data",
      extensions: [".yang"]
    },
    YARA: {
      type: "programming",
      color: "#220000",
      extensions: [".yar", ".yara"]
    },
    YASnippet: {
      type: "markup",
      color: "#32ab90",
      extensions: [".yasnippet"]
    },
    Yacc: {
      type: "programming",
      color: "#4b6c4b",
      extensions: [".y", ".yacc", ".yy"]
    },
    Yul: {
      type: "programming",
      color: "#794932",
      extensions: [".yul"]
    },
    ZAP: {
      type: "programming",
      color: "#0d665e",
      extensions: [".zap", ".xzap"]
    },
    ZIL: {
      type: "programming",
      color: "#dc75e5",
      extensions: [".zil", ".mud"]
    },
    Zeek: {
      type: "programming",
      extensions: [".zeek", ".bro"]
    },
    ZenScript: {
      type: "programming",
      color: "#00bcd1",
      extensions: [".zs"]
    },
    Zephir: {
      type: "programming",
      color: "#118f9e",
      extensions: [".zep"]
    },
    Zig: {
      type: "programming",
      color: "#ec915c",
      extensions: [".zig", ".zig.zon"]
    },
    Zimpl: {
      type: "programming",
      color: "#d67711",
      extensions: [".zimpl", ".zmpl", ".zpl"]
    },
    Zmodel: {
      type: "data",
      color: "#ff7100",
      extensions: [".zmodel"]
    },
    "cURL Config": {
      type: "data",
      filenames: [".curlrc", "_curlrc"]
    },
    crontab: {
      type: "data",
      color: "#ead7ac",
      filenames: ["crontab"]
    },
    desktop: {
      type: "data",
      extensions: [".desktop", ".desktop.in"]
    },
    dircolors: {
      type: "data",
      extensions: [".dircolors"],
      filenames: [".dir_colors", ".dircolors", "DIR_COLORS", "_dir_colors", "_dircolors", "dir_colors"]
    },
    eC: {
      type: "programming",
      color: "#913960",
      extensions: [".ec", ".eh"]
    },
    edn: {
      type: "data",
      extensions: [".edn"]
    },
    fish: {
      type: "programming",
      color: "#4aae47",
      extensions: [".fish"]
    },
    hoon: {
      type: "programming",
      color: "#00b171",
      extensions: [".hoon"]
    },
    iCalendar: {
      type: "data",
      color: "#ec564c",
      extensions: [".ics", ".ical"]
    },
    jq: {
      type: "programming",
      color: "#c7254e",
      extensions: [".jq"]
    },
    kvlang: {
      type: "markup",
      color: "#1da6e0",
      extensions: [".kv"]
    },
    "mIRC Script": {
      type: "programming",
      color: "#3d57c3",
      extensions: [".mrc"]
    },
    mcfunction: {
      type: "programming",
      color: "#e22837",
      extensions: [".mcfunction"]
    },
    mdsvex: {
      type: "markup",
      color: "#5f9ea0",
      extensions: [".svx"]
    },
    mupad: {
      type: "programming",
      color: "#244963",
      extensions: [".mu"]
    },
    nanorc: {
      type: "data",
      color: "#2d004d",
      extensions: [".nanorc"],
      filenames: [".nanorc", "nanorc"]
    },
    nesC: {
      type: "programming",
      color: "#94b0c7",
      extensions: [".nc"]
    },
    ooc: {
      type: "programming",
      color: "#b0b77e",
      extensions: [".ooc"]
    },
    "pkg-config": {
      type: "data",
      color: "#2b5e82",
      extensions: [".pc", ".pc.in"]
    },
    q: {
      type: "programming",
      color: "#0040cd",
      extensions: [".q"]
    },
    reStructuredText: {
      type: "prose",
      color: "#141414",
      extensions: [".rst", ".rest", ".rest.txt", ".rst.txt"]
    },
    sed: {
      type: "programming",
      color: "#64b970",
      extensions: [".sed"]
    },
    templ: {
      type: "markup",
      color: "#66d0dd",
      extensions: [".templ"]
    },
    ucode: {
      type: "programming",
      color: "#00b8d4",
      extensions: [".uc"]
    },
    vCard: {
      type: "data",
      color: "#ee2647",
      extensions: [".vcf"]
    },
    wisp: {
      type: "programming",
      color: "#7582d1",
      extensions: [".wisp"]
    },
    xBase: {
      type: "programming",
      color: "#403a40",
      extensions: [".prg", ".ch", ".prw"]
    }
  },
  vendored: [
    "(^|/)cache/",
    "^[Dd]ependencies/",
    "(^|/)dist/",
    "^deps/",
    "(^|/)configure$",
    "(^|/)config\\.guess$",
    "(^|/)config\\.sub$",
    "(^|/)aclocal\\.m4",
    "(^|/)libtool\\.m4",
    "(^|/)ltoptions\\.m4",
    "(^|/)ltsugar\\.m4",
    "(^|/)ltversion\\.m4",
    "(^|/)lt~obsolete\\.m4",
    "(^|/)dotnet-install\\.(ps1|sh)$",
    "(^|/)cpplint\\.py",
    "(^|/)node_modules/",
    "(^|/)\\.yarn/releases/",
    "(^|/)\\.yarn/plugins/",
    "(^|/)\\.yarn/sdks/",
    "(^|/)\\.yarn/versions/",
    "(^|/)\\.yarn/unplugged/",
    "(^|/)_esy$",
    "(^|/)bower_components/",
    "^rebar$",
    "(^|/)erlang\\.mk",
    "(^|/)Godeps/_workspace/",
    "(^|/)testdata/",
    "(^|/)\\.indent\\.pro",
    "(\\.|-)min\\.(js|css)$",
    "([^\\s]*)import\\.(css|less|scss|styl)$",
    "(^|/)bootstrap([^/.]*)(\\..*)?\\.(js|css|less|scss|styl)$",
    "(^|/)custom\\.bootstrap([^\\s]*)(js|css|less|scss|styl)$",
    "(^|/)font-?awesome\\.(css|less|scss|styl)$",
    "(^|/)font-?awesome/.*\\.(css|less|scss|styl)$",
    "(^|/)foundation\\.(css|less|scss|styl)$",
    "(^|/)normalize\\.(css|less|scss|styl)$",
    "(^|/)skeleton\\.(css|less|scss|styl)$",
    "(^|/)[Bb]ourbon/.*\\.(css|less|scss|styl)$",
    "(^|/)animate\\.(css|less|scss|styl)$",
    "(^|/)materialize\\.(css|less|scss|styl|js)$",
    "(^|/)select2/.*\\.(css|scss|js)$",
    "(^|/)bulma\\.(css|sass|scss)$",
    "(3rd|[Tt]hird)[-_]?[Pp]arty/",
    "(^|/)vendors?/",
    "(^|/)[Ee]xtern(als?)?/",
    "(^|/)[Vv]+endor/",
    "^debian/",
    "(^|/)run\\.n$",
    "(^|/)bootstrap-datepicker/",
    "(^|/)jquery([^.]*)\\.js$",
    "(^|/)jquery\\-\\d\\.\\d+(\\.\\d+)?\\.js$",
    "(^|/)jquery\\-ui(\\-\\d\\.\\d+(\\.\\d+)?)?(\\.\\w+)?\\.(js|css)$",
    "(^|/)jquery\\.(ui|effects)\\.([^.]*)\\.(js|css)$",
    "(^|/)jquery\\.fn\\.gantt\\.js",
    "(^|/)jquery\\.fancybox\\.(js|css)",
    "(^|/)fuelux\\.js",
    "(^|/)jquery\\.fileupload(-\\w+)?\\.js$",
    "(^|/)jquery\\.dataTables\\.js",
    "(^|/)bootbox\\.js",
    "(^|/)pdf\\.worker\\.js",
    "(^|/)slick\\.\\w+.js$",
    "(^|/)Leaflet\\.Coordinates-\\d+\\.\\d+\\.\\d+\\.src\\.js$",
    "(^|/)leaflet\\.draw-src\\.js",
    "(^|/)leaflet\\.draw\\.css",
    "(^|/)Control\\.FullScreen\\.css",
    "(^|/)Control\\.FullScreen\\.js",
    "(^|/)leaflet\\.spin\\.js",
    "(^|/)wicket-leaflet\\.js",
    "(^|/)\\.sublime-project",
    "(^|/)\\.sublime-workspace",
    "(^|/)\\.vscode/",
    "(^|/)prototype(.*)\\.js$",
    "(^|/)effects\\.js$",
    "(^|/)controls\\.js$",
    "(^|/)dragdrop\\.js$",
    "(.*?)\\.d\\.ts$",
    "(^|/)mootools([^.]*)\\d+\\.\\d+.\\d+([^.]*)\\.js$",
    "(^|/)dojo\\.js$",
    "(^|/)MochiKit\\.js$",
    "(^|/)yahoo-([^.]*)\\.js$",
    "(^|/)yui([^.]*)\\.js$",
    "(^|/)ckeditor\\.js$",
    "(^|/)tiny_mce([^.]*)\\.js$",
    "(^|/)tiny_mce/(langs|plugins|themes|utils)",
    "(^|/)ace-builds/",
    "(^|/)fontello(.*?)\\.css$",
    "(^|/)MathJax/",
    "(^|/)Chart\\.js$",
    "(^|/)[Cc]ode[Mm]irror/(\\d+\\.\\d+/)?(lib|mode|theme|addon|keymap|demo)",
    "(^|/)shBrush([^.]*)\\.js$",
    "(^|/)shCore\\.js$",
    "(^|/)shLegacy\\.js$",
    "(^|/)angular([^.]*)\\.js$",
    "(^|\\/)d3(\\.v\\d+)?([^.]*)\\.js$",
    "(^|/)react(-[^.]*)?\\.js$",
    "(^|/)flow-typed/.*\\.js$",
    "(^|/)modernizr\\-\\d\\.\\d+(\\.\\d+)?\\.js$",
    "(^|/)modernizr\\.custom\\.\\d+\\.js$",
    "(^|/)knockout-(\\d+\\.){3}(debug\\.)?js$",
    "(^|/)docs?/_?(build|themes?|templates?|static)/",
    "(^|/)admin_media/",
    "(^|/)env/",
    "(^|/)fabfile\\.py$",
    "(^|/)waf$",
    "(^|/)\\.osx$",
    "\\.xctemplate/",
    "\\.imageset/",
    "(^|/)Carthage/",
    "(^|/)Sparkle/",
    "(^|/)Crashlytics\\.framework/",
    "(^|/)Fabric\\.framework/",
    "(^|/)BuddyBuildSDK\\.framework/",
    "(^|/)Realm\\.framework",
    "(^|/)RealmSwift\\.framework",
    "(^|/)\\.gitattributes$",
    "(^|/)\\.gitignore$",
    "(^|/)\\.gitmodules$",
    "(^|/)gradlew$",
    "(^|/)gradlew\\.bat$",
    "(^|/)gradle/wrapper/",
    "(^|/)mvnw$",
    "(^|/)mvnw\\.cmd$",
    "(^|/)\\.mvn/wrapper/",
    "-vsdoc\\.js$",
    "\\.intellisense\\.js$",
    "(^|/)jquery([^.]*)\\.validate(\\.unobtrusive)?\\.js$",
    "(^|/)jquery([^.]*)\\.unobtrusive\\-ajax\\.js$",
    "(^|/)[Mm]icrosoft([Mm]vc)?([Aa]jax|[Vv]alidation)(\\.debug)?\\.js$",
    "(^|/)[Pp]ackages\\/.+\\.\\d+\\/",
    "(^|/)extjs/.*?\\.js$",
    "(^|/)extjs/.*?\\.xml$",
    "(^|/)extjs/.*?\\.txt$",
    "(^|/)extjs/.*?\\.html$",
    "(^|/)extjs/.*?\\.properties$",
    "(^|/)extjs/\\.sencha/",
    "(^|/)extjs/docs/",
    "(^|/)extjs/builds/",
    "(^|/)extjs/cmd/",
    "(^|/)extjs/examples/",
    "(^|/)extjs/locale/",
    "(^|/)extjs/packages/",
    "(^|/)extjs/plugins/",
    "(^|/)extjs/resources/",
    "(^|/)extjs/src/",
    "(^|/)extjs/welcome/",
    "(^|/)html5shiv\\.js$",
    "(^|/)[Tt]ests?/fixtures/",
    "(^|/)[Ss]pecs?/fixtures/",
    "(^|/)cordova([^.]*)\\.js$",
    "(^|/)cordova\\-\\d\\.\\d(\\.\\d)?\\.js$",
    "(^|/)foundation(\\..*)?\\.js$",
    "(^|/)Vagrantfile$",
    "(^|/)\\.[Dd][Ss]_[Ss]tore$",
    "(^|/)inst/extdata/",
    "(^|/)octicons\\.css",
    "(^|/)sprockets-octicons\\.scss",
    "(^|/)activator$",
    "(^|/)activator\\.bat$",
    "(^|/)proguard\\.pro$",
    "(^|/)proguard-rules\\.pro$",
    "(^|/)puphpet/",
    "(^|/)\\.google_apis/",
    "(^|/)Jenkinsfile$",
    "(^|/)\\.gitpod\\.Dockerfile$",
    "(^|/)\\.github/",
    "(^|/)\\.obsidian/",
    "(^|/)\\.teamcity/",
    "(^|/)xvba_modules/"
  ]
};

// packages/core/src/languages/languages.ts
var OTHER_LANGUAGE = "Other";
var KNOWN = new Set(linguist_languages_default.names);
function isKnownLanguage(name) {
  return KNOWN.has(name);
}
function isPublishableLanguage(name) {
  return name === OTHER_LANGUAGE || isKnownLanguage(name);
}
function publishedLanguage(name) {
  return isKnownLanguage(name) ? name : OTHER_LANGUAGE;
}
var EXTENSION_OVERRIDES = {
  ".md": "Markdown",
  ".rs": "Rust",
  ".m": "Objective-C",
  ".yaml": "YAML",
  ".yml": "YAML",
  ".sql": "SQL",
  ".html": "HTML",
  ".txt": "Text",
  ".cfg": "INI",
  ".sc": "Scala"
};
var FILES = linguist_languages_default.files;
var TYPE_RANK = { programming: 0, markup: 1, data: 2, prose: 3 };
var ORDER = new Map(linguist_languages_default.names.map((name, index) => [name, index]));
function buildIndexes() {
  const byFilename = new Map;
  const byExtension = new Map;
  for (const [name, entry] of Object.entries(FILES)) {
    for (const filename of entry.filenames ?? [])
      byFilename.set(filename, [...byFilename.get(filename) ?? [], name]);
    for (const extension of entry.extensions ?? []) {
      const key = extension.toLowerCase();
      byExtension.set(key, [...byExtension.get(key) ?? [], name]);
    }
  }
  return { byFilename, byExtension };
}
var { byFilename, byExtension } = buildIndexes();
function choose(candidates, extension) {
  if (extension !== undefined) {
    const override = EXTENSION_OVERRIDES[extension];
    if (override !== undefined && candidates.includes(override))
      return override;
  }
  const isPrimary = (name) => extension !== undefined && FILES[name]?.extensions?.[0]?.toLowerCase() === extension;
  return [...candidates].sort((a, b) => Number(isPrimary(b)) - Number(isPrimary(a)) || (TYPE_RANK[FILES[a]?.type ?? ""] ?? 4) - (TYPE_RANK[FILES[b]?.type ?? ""] ?? 4) || (ORDER.get(a) ?? 0) - (ORDER.get(b) ?? 0))[0];
}
function languageOfPath(path) {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const named = byFilename.get(base);
  if (named !== undefined)
    return choose(named);
  const lower = base.toLowerCase();
  for (let dot = lower.indexOf(".", 1);dot !== -1; dot = lower.indexOf(".", dot + 1)) {
    const extension = lower.slice(dot);
    const candidates = byExtension.get(extension);
    if (candidates !== undefined)
      return choose(candidates, extension);
  }
  return OTHER_LANGUAGE;
}
// packages/core/src/cards/commit-style.ts
var SMALL_LINES = COMMIT_SIZE_BINS[2];
// packages/core/src/languages/language-lines.ts
function byLinesChanged(a, b) {
  return b.added + b.removed - (a.added + a.removed) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
function sumLanguageLines(lists, nameOf = (name) => name) {
  const totals = new Map;
  for (const list of lists) {
    for (const language of list ?? []) {
      const name = nameOf(language.name);
      const total = totals.get(name) ?? { added: 0, removed: 0 };
      totals.set(name, { added: total.added + language.added, removed: total.removed + language.removed });
    }
  }
  return [...totals.entries()].filter(([, t]) => t.added + t.removed > 0).map(([name, t]) => ({ name, added: t.added, removed: t.removed })).sort(byLinesChanged);
}
// packages/core/src/schema/config.ts
var SHOWN_TROPHIES = 3;
var CARD_LAYOUTS = ["signal", "instrument", "ledger"];
var CARD_PRESETS = [
  "signal",
  "instrument",
  "ledger",
  "monochrome",
  "high-contrast",
  "matrix",
  "synthwave",
  "sunrise",
  "deep-sea",
  "forest",
  "bubblegum",
  "ember"
];
var CARD_MODES = ["auto", "light", "dark"];
var CARD_LANGUAGE_COLORS = ["language", "preset"];
var CARD_PRESET_COLORED = ["monochrome", "high-contrast"];
var CARD_LANGUAGE_MARKS = ["logo", "square"];
var CARD_LANGUAGE_LOGOS = ["respect", "recolor"];
var CARD_NAMES = [
  "profile",
  "languages",
  "activity",
  "rhythm",
  "pull-requests",
  "commit-style",
  "projects"
];
var MAX_SCOPED_CARDS = 20;
var MAX_LANGUAGE_COLOR_OVERRIDES = 100;
var DEFAULTS = {
  countReposYouDontOwn: true,
  timezone: "UTC",
  coAuthoredLines: "none",
  languagesTop: 5,
  languagesMinShare: 0.01,
  showCount: false,
  firstReviewTimes: false,
  anonymousShow: "everything",
  groupLabel: "All",
  cardLayout: "signal",
  cardPreset: "signal",
  cardMode: "auto",
  cardLanguageMarks: "logo",
  cardLanguageLogos: "respect"
};
var Source = _Object_({
  label: SourceLabel,
  kind: Literal("github", { description: "Where the activity comes from. Only GitHub for now." }),
  secret: SourceSecret
}, { additionalProperties: false });
var RepoRef = Union([RepoNodeId, PublicRepoName], {
  description: "A repo by node ID (required for private repos) or, for a public repo, as owner/name."
});
var CardName = Enum(CARD_NAMES, { description: `A card: ${CARD_NAMES.join(", ")}.` });
var ScopedCardSchema = Union([
  _Object_({ card: CardName, group: GroupLabel }, { additionalProperties: false }),
  _Object_({ card: CardName, repo: RepoRef }, { additionalProperties: false })
]);
var Group = _Object_({
  label: GroupLabel,
  sources: Optional(_Array_(SourceLabel, { maxItems: 99, description: "Sources whose repos, except forks, count here." })),
  repos: Optional(_Array_(RepoRef, {
    maxItems: 2000,
    description: "Single repos that count here, with your commits, PRs, reviews and issues in them (for a private repo outside every source owner that only a source after the first can see, only its commits and lines). Not forks."
  })),
  countReposYouDontOwn: Optional(Boolean2({ description: "This group's own countReposYouDontOwn; it needs at least one source." }))
}, { additionalProperties: false });
var ConfigSchema = _Object_({
  schemaVersion: SchemaVersion,
  timezone: Optional(TimeZone),
  sources: _Array_(Source, { minItems: 1, maxItems: 99 }),
  groups: Optional(_Array_(Group, { minItems: 1, maxItems: 20 })),
  private: Optional(_Object_({
    default: Optional(Enum(["totals"], { description: "Private repos appear only in totals." })),
    anonymousRows: Optional(_Array_(_Object_({ id: RepoNodeId, number: AnonymousNumber, show: Optional(AnonymousShow) }, { additionalProperties: false }), {
      maxItems: 500,
      description: 'Private repos shown as "Private project N": each by node ID, with its number N and, optionally, what its own row shows.'
    })),
    anonymousShow: Optional(Enum(ANONYMOUS_SHOW_LEVELS, {
      description: `What anonymous rows show unless a row sets its own: counts, lines or everything. Default ${DEFAULTS.anonymousShow}.`
    })),
    showCount: Optional(Boolean2({
      description: `Publish how many private repos were counted. A count of 1 or 2 points at specific projects. Default ${DEFAULTS.showCount}.`
    }))
  }, { additionalProperties: false })),
  named: Optional(_Object_({
    repos: Optional(_Array_(RepoNodeId, { maxItems: 500, description: "Private repos shown by name." })),
    owners: Optional(_Array_(OwnerLogin, { maxItems: 100, description: "Owners shown by name." }))
  }, { additionalProperties: false })),
  firstReviewTimes: Optional(Boolean2({
    description: `Publish how long your PRs wait for someone else's first review. That's a collaborator's timing, so it's off by default, and on it appears only in group rows and public repos' own rows, never in a private repo's own row. A group whose only active repo is private shows that repo's. Default ${DEFAULTS.firstReviewTimes}.`
  })),
  countReposYouDontOwn: Optional(Boolean2({
    description: `Count your work in repos no source owns: your PRs, reviews and issues there, and your commits where you have a merged PR (only merged work is in their history). Each group can set its own. Default ${DEFAULTS.countReposYouDontOwn}.`
  })),
  coAuthoredLines: Optional(Enum(["none", "split", "full"], {
    description: `Lines from a commit someone else is also on (another author, or a Co-authored-by trailer that isn't a bot or empty): none, split equally between them, or full. Such commits still count as commits. Default ${DEFAULTS.coAuthoredLines}.`
  })),
  exclude: Optional(_Array_(PlainText(200, "A glob of paths whose lines don't count. With a slash it matches from the repo's root (docs/**, or docs/ for a folder); without one it matches a file name anywhere (*.snap). A ** segment spans any number of folders, * and ? stay within one; case matters, and !, {} and [] have no special meaning."), { maxItems: 100 })),
  languages: Optional(_Object_({
    top: Optional(Integer({
      minimum: 3,
      maximum: 8,
      description: `Languages shown before Other. Default ${DEFAULTS.languagesTop}.`
    })),
    minShare: Optional(Number2({
      minimum: 0,
      maximum: 0.2,
      description: `Languages below this share go to Other. Default ${DEFAULTS.languagesMinShare}.`
    }))
  }, { additionalProperties: false })),
  cards: Optional(_Object_({
    layout: Optional(Union(CARD_LAYOUTS.map((name) => Literal(name)), {
      description: `How the cards arrange their figures: ${CARD_LAYOUTS.join(", ")}. Default ${DEFAULTS.cardLayout}.`
    })),
    preset: Optional(Union(CARD_PRESETS.map((name) => Literal(name)), {
      description: `The cards' colors and faces, any of the ${CARD_PRESETS.length} presets. Default ${DEFAULTS.cardPreset}.`
    })),
    mode: Optional(Union(CARD_MODES.map((name) => Literal(name)), {
      description: `light, dark, or auto to follow the reader's color scheme. Default ${DEFAULTS.cardMode}.`
    })),
    languageColors: Optional(Union(CARD_LANGUAGE_COLORS.map((name) => Literal(name)), {
      description: `language to draw each language in its own color (GitHub's, or its logo's), fitted to the card; preset for the preset's chart colors. Left out, ${CARD_PRESET_COLORED.join(" and ")} take preset, and every other preset takes language.`
    })),
    languageMarks: Optional(Union(CARD_LANGUAGE_MARKS.map((name) => Literal(name)), {
      description: `logo to mark each language with its logo where it has one; square for a square in its color. Default ${DEFAULTS.cardLanguageMarks}.`
    })),
    languageLogos: Optional(Union(CARD_LANGUAGE_LOGOS.map((name) => Literal(name)), {
      description: `respect to draw a logo whose owner asks that it not be recolored in its own colors, except on a card that takes the preset's colors, which draws it in black or white, against some owners' rules; recolor to tint every logo in its language's color, against some owners' rules. Either way, a logo whose licence forbids recoloring draws the three-dot mark wherever it would be recolored. Default ${DEFAULTS.cardLanguageLogos}.`
    })),
    languageColorOverrides: Optional(Record(String2(), String2({ pattern: "^#[0-9a-fA-F]{6}$" }), {
      maxProperties: MAX_LANGUAGE_COLOR_OVERRIDES,
      description: "A color (#rrggbb) for each language named, by its Linguist name or Other, used in place of the one the card would pick, and its logo tinted in it (against some owners' rules; a logo whose licence forbids recoloring draws the three-dot mark instead); still fitted to reach 3:1 on the card. Leave a language out for its default color."
    })),
    scoped: Optional(_Array_(ScopedCardSchema, {
      maxItems: MAX_SCOPED_CARDS,
      description: "Extra cards, each counting one group (by its label) or one repo: a public repo as owner/name, or a private one listed in named.repos by its node ID. A private repo with no name never gets a card. The usual cards stay as they are."
    })),
    trophies: Optional(_Array_(String2({ pattern: "^[a-z]+(-[a-z]+)*$", maxLength: 40 }), {
      maxItems: SHOWN_TROPHIES,
      description: `Up to ${SHOWN_TROPHIES} trophies the profile card shows, by id (night-owl, full-tally and so on), in order, when earned. Left out, it shows the earned ones with the highest levels.`
    }))
  }, { additionalProperties: false }))
}, {
  additionalProperties: false,
  title: "Tallied config",
  description: "tallied.yml: what Tallied collects, and which repos and owners it shows by name."
});
function groupLabels(config) {
  return config.groups === undefined ? [DEFAULTS.groupLabel] : config.groups.map((group) => group.label);
}
function resolveConfig(config) {
  const countReposYouDontOwn = config.countReposYouDontOwn ?? DEFAULTS.countReposYouDontOwn;
  const groups = config.groups ?? [{ label: DEFAULTS.groupLabel, sources: config.sources.map((s) => s.label) }];
  return {
    schemaVersion: config.schemaVersion,
    timezone: config.timezone,
    sources: config.sources,
    groups: groups.map((group) => ({
      label: group.label,
      sources: group.sources ?? [],
      repos: group.repos ?? [],
      countReposYouDontOwn: group.countReposYouDontOwn ?? countReposYouDontOwn
    })),
    private: {
      default: "totals",
      anonymousRows: (config.private?.anonymousRows ?? []).map((row) => ({
        id: row.id,
        number: row.number,
        show: row.show ?? config.private?.anonymousShow ?? DEFAULTS.anonymousShow
      })),
      showCount: config.private?.showCount ?? DEFAULTS.showCount
    },
    named: { repos: config.named?.repos ?? [], owners: config.named?.owners ?? [] },
    firstReviewTimes: config.firstReviewTimes ?? DEFAULTS.firstReviewTimes,
    countReposYouDontOwn,
    coAuthoredLines: config.coAuthoredLines ?? DEFAULTS.coAuthoredLines,
    exclude: config.exclude ?? [],
    languages: {
      top: config.languages?.top ?? DEFAULTS.languagesTop,
      minShare: config.languages?.minShare ?? DEFAULTS.languagesMinShare
    },
    cards: {
      layout: config.cards?.layout ?? DEFAULTS.cardLayout,
      preset: config.cards?.preset ?? DEFAULTS.cardPreset,
      mode: config.cards?.mode ?? DEFAULTS.cardMode,
      languageColors: config.cards?.languageColors,
      languageMarks: config.cards?.languageMarks ?? DEFAULTS.cardLanguageMarks,
      languageLogos: config.cards?.languageLogos ?? DEFAULTS.cardLanguageLogos,
      languageColorOverrides: Object.fromEntries(Object.entries(config.cards?.languageColorOverrides ?? {}).map(([name, color]) => [name, color.toLowerCase()])),
      trophies: config.cards?.trophies ?? [],
      scoped: config.cards?.scoped ?? []
    }
  };
}

// packages/core/src/publish/sparse.ts
function addCounts(into, from, fields) {
  const out = {};
  for (const field of fields) {
    const sum = (into[field] ?? 0) + (from[field] ?? 0);
    if (sum > 0)
      out[field] = sum;
  }
  return out;
}

// packages/core/src/prs/pr-flow.ts
var DURATION_HOUR_BINS = [0, 1, 4, 24, 72, 168, 720];
var plural = (n, unit) => `${n} ${unit}${n === 1 ? "" : "s"}`;
var hoursText = (hours) => hours % 24 === 0 && hours > 0 ? plural(hours / 24, "day") : plural(hours, "hour");
var DURATION_HOUR_BIN_TEXT = DURATION_HOUR_BINS.map((low, index) => {
  const next = DURATION_HOUR_BINS[index + 1];
  if (index === 0)
    return `under ${hoursText(next ?? 1)}`;
  return next === undefined ? `${hoursText(low)} or more` : `${hoursText(low)} to ${hoursText(next)}`;
}).join(", ");
var DURATION_HOUR_RANGES = DURATION_HOUR_BINS.map((low, index) => ({ fromHours: low, toHours: DURATION_HOUR_BINS[index + 1] }));
function hourBin(from, to) {
  const hours = (Date.parse(to) - Date.parse(from)) / 3600000;
  if (Number.isNaN(hours))
    return;
  return String(binOf(DURATION_HOUR_BINS, hours) ?? 0);
}
function firstReviewsPublished(firstReviewTimes, kind) {
  return firstReviewTimes && (kind === undefined || kind === "public");
}
var REVIEW_OUTCOMES = ["approved", "changesRequested", "commented", "dismissed"];
function reviewOutcome(state) {
  const outcomes = {
    APPROVED: "approved",
    CHANGES_REQUESTED: "changesRequested",
    COMMENTED: "commented",
    DISMISSED: "dismissed"
  };
  return outcomes[state];
}
var COUNT_FIELDS = ["prsClosed", "reviewComments"];
var RECORD_FIELDS = [
  "prMergeHours",
  "prFirstReviewHours",
  "reviewOutcomes",
  "reviewResponseHours"
];
function prSizes(lines) {
  const bin = sizeBin(lines);
  if (bin === undefined)
    return {};
  return { prSizes: COMMIT_SIZE_BINS.map((_, index) => index === bin ? 1 : 0) };
}
function addPrFlow(into, from) {
  const out = { ...addCounts(into, from, COUNT_FIELDS) };
  for (const field of RECORD_FIELDS) {
    const sum = {};
    for (const record of [into[field], from[field]]) {
      for (const [key, n] of Object.entries(record ?? {}))
        if ((n ?? 0) > 0)
          sum[key] = (sum[key] ?? 0) + (n ?? 0);
    }
    if (Object.keys(sum).length > 0)
      out[field] = sum;
  }
  const sizes = COMMIT_SIZE_BINS.map((_, index) => (into.prSizes?.[index] ?? 0) + (from.prSizes?.[index] ?? 0));
  if (sizes.some((n) => n > 0))
    out.prSizes = sizes;
  return out;
}
function addPrFlowInto(target, flow) {
  const sum = addPrFlow(target, flow);
  for (const field of [...COUNT_FIELDS, ...RECORD_FIELDS, "prSizes"])
    delete target[field];
  Object.assign(target, sum);
}

// packages/core/src/trophies/year.ts
var MIN_SAMPLE = 10;
var MIN_LINES = 1000;
var ladder = (...thresholds) => () => thresholds;
var earnedIf = (earned) => earned ? 1 : 0;
var sum = (values) => values.reduce((total, n) => total + n, 0);
var percent = (share) => Math.round(share * 1000) / 10;
var countIn = (bins, pick) => sum(bins.filter(pick).map((bin) => bin.count));
function medianOf(bins) {
  const index = medianBin(bins.map((bin) => bin.count));
  return index === undefined ? undefined : bins[index];
}

// packages/core/src/trophies/activity.ts
var mondayOf = (date) => addDays(date, -weekdayOf(date));
function monthStart(date, months) {
  let month = `${date.slice(0, 7)}-01`;
  for (let n = 0;n < months; n++)
    month = `${addDays(month, -1).slice(0, 7)}-01`;
  return month;
}
var ACTIVITY_TROPHIES = [
  {
    id: "full-tally",
    name: "Full Tally",
    card: "activity",
    needs: ["timezone"],
    levels: (year) => {
      let weeks = 0;
      for (let monday = mondayOf(year.from);monday <= year.to; monday = addDays(monday, 7))
        weeks += 1;
      return [10, 20, 30, 40, weeks];
    },
    measure: (year) => new Set([...year.active].map(mondayOf)).size
  },
  {
    id: "every-month",
    name: "Every Month",
    card: "activity",
    needs: ["timezone"],
    measure: (year) => {
      const first = monthStart(year.to, 12);
      const months = new Set(rowsIn(year.file, { from: first, to: year.to }).filter(isActive).map((row) => row.date.slice(0, 7)));
      return earnedIf(Array.from({ length: 12 }, (_, n) => monthStart(year.to, n + 1).slice(0, 7)).every((m) => months.has(m)));
    }
  },
  {
    id: "long-gate",
    name: "Long Gate",
    card: "activity",
    needs: ["timezone"],
    levels: ladder(7, 14, 30, 60, 100),
    measure: (year) => year.streaks.longest
  },
  {
    id: "steady",
    name: "Steady",
    card: "activity",
    needs: ["timezone"],
    levels: ladder(25, 50, 100, 150, 200),
    measure: (year) => year.active.size
  },
  {
    id: "comeback",
    name: "Comeback",
    card: "activity",
    needs: ["timezone"],
    measure: (year) => {
      const days = [...year.active].sort();
      return earnedIf(days.some((day, i) => i > 0 && addDays(days[i - 1] ?? day, 31) <= day));
    }
  },
  {
    id: "weekends-off",
    name: "Weekends Off",
    card: "activity",
    needs: ["timezone"],
    levels: ladder(5, 10, 20, 30, 40),
    measure: (year) => {
      const workedThatWeek = (saturday) => [1, 2, 3, 4, 5].some((n) => year.active.has(addDays(saturday, -n)));
      let off = 0;
      for (let saturday = addDays(mondayOf(year.from), 5);addDays(saturday, 1) <= year.to; saturday = addDays(saturday, 7)) {
        const quiet = !year.active.has(saturday) && !year.active.has(addDays(saturday, 1));
        if (saturday >= year.from && quiet && workedThatWeek(saturday))
          off += 1;
      }
      return off;
    }
  }
];

// packages/core/src/trophies/commit-style.ts
var typeCount = (year, type) => year.style.types.find((t) => t.type === type)?.commits ?? 0;
function medianUnder(bins, limit) {
  if (sum(bins.map((bin) => bin.count)) < MIN_SAMPLE)
    return;
  const median = medianOf(bins);
  return earnedIf(median?.to !== undefined && median.to < limit);
}
var COMMIT_STYLE_TROPHIES = [
  {
    id: "committed",
    name: "Committed",
    card: "commit-style",
    levels: ladder(50, 100, 250, 500, 1000),
    measure: (year) => year.style.commits
  },
  {
    id: "tidy-history",
    name: "Tidy History",
    card: "commit-style",
    levels: ladder(50, 60, 70, 80, 90),
    measure: (year) => year.style.commits < MIN_SAMPLE ? undefined : percent(year.style.conventionalShare)
  },
  {
    id: "small-steps",
    name: "Small Steps",
    card: "commit-style",
    measure: (year) => medianUnder(year.style.sizes ?? [], 50)
  },
  {
    id: "clear-subjects",
    name: "Clear Subjects",
    card: "commit-style",
    measure: (year) => medianUnder(year.style.subjectLengths, 50)
  },
  {
    id: "fixer",
    name: "Fixer",
    card: "commit-style",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (y) => typeCount(y, "fix")
  },
  {
    id: "builder",
    name: "Builder",
    card: "commit-style",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (y) => typeCount(y, "feat")
  },
  {
    id: "docs-keeper",
    name: "Docs Keeper",
    card: "commit-style",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (y) => typeCount(y, "docs")
  },
  {
    id: "refactorer",
    name: "Refactorer",
    card: "commit-style",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (y) => typeCount(y, "refactor")
  }
];

// packages/core/src/trophies/languages.ts
var linesOf = (language) => language.added + language.removed;
function shares(year) {
  const total = sum(year.languages.map(linesOf));
  if (total < MIN_LINES)
    return;
  return year.languages.filter((l) => l.name !== OTHER_LANGUAGE).map((l) => linesOf(l) / total);
}
var withShares = (rule) => (year) => {
  const all = shares(year);
  return all === undefined ? undefined : earnedIf(rule(all));
};
var LANGUAGE_TROPHIES = [
  {
    id: "polyglot",
    name: "Polyglot",
    card: "languages",
    levels: ladder(2, 3, 5, 7, 10),
    measure: (year) => year.languages.filter((l) => l.name !== OTHER_LANGUAGE && linesOf(l) > 0).length
  },
  {
    id: "well-rounded",
    name: "Well Rounded",
    card: "languages",
    measure: withShares((all) => all.filter((share) => share > 0.1).length >= 3)
  },
  {
    id: "specialist",
    name: "Specialist",
    card: "languages",
    measure: withShares((all) => all.some((share) => share >= 0.8))
  },
  {
    id: "bilingual",
    name: "Bilingual",
    card: "languages",
    measure: withShares((all) => all.filter((share) => share > 0.3).length >= 2)
  }
];

// packages/core/src/trophies/projects.ts
var PROJECT_TROPHIES = [
  {
    id: "shipped",
    name: "Shipped",
    card: "projects",
    measure: (year) => earnedIf(year.releases.releases > 0)
  },
  {
    id: "shipper",
    name: "Shipper",
    card: "projects",
    levels: ladder(2, 3, 5, 10, 25),
    measure: (year) => year.releases.releases
  },
  {
    id: "test-minded",
    name: "Test Minded",
    card: "projects",
    levels: ladder(10, 20, 30, 40, 50),
    measure: (year) => {
      const share = year.testShare;
      return share === undefined || share.lines < MIN_LINES ? undefined : percent(share.share);
    }
  },
  {
    id: "starred",
    name: "Starred",
    card: "projects",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => Math.max(0, ...year.file.repos.map((repo) => ("stars" in repo) ? repo.stars ?? 0 : 0))
  },
  {
    id: "followed",
    name: "Followed",
    card: "projects",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => year.file.followers ?? 0
  },
  {
    id: "many-projects",
    name: "Many Projects",
    card: "projects",
    levels: ladder(2, 3, 5, 7, 10),
    measure: (year) => new Set(year.repoRows.filter(isActive).map((row) => row.repo)).size
  }
];

// packages/core/src/trophies/pull-requests.ts
var PULL_REQUEST_TROPHIES = [
  {
    id: "first-merge",
    name: "First Merge",
    card: "pull-requests",
    measure: (year) => earnedIf(year.flow.merged > 0)
  },
  {
    id: "merge-train",
    name: "Merge Train",
    card: "pull-requests",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => year.flow.merged
  },
  {
    id: "fast-lane",
    name: "Fast Lane",
    card: "pull-requests",
    measure: (year) => {
      if (year.flow.merged <= MIN_SAMPLE)
        return;
      const median = medianOf(year.flow.timeToMerge.bins);
      return earnedIf(median?.toHours !== undefined && median.toHours <= 1);
    }
  },
  {
    id: "second-pair-of-eyes",
    name: "Second Pair of Eyes",
    card: "pull-requests",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => year.depth.reviews
  },
  {
    id: "thorough",
    name: "Thorough",
    card: "pull-requests",
    measure: (year) => year.depth.reviews <= MIN_SAMPLE ? undefined : earnedIf(year.depth.commentsPerReview >= 2)
  },
  {
    id: "well-reviewed",
    name: "Well Reviewed",
    card: "pull-requests",
    needs: ["firstReviewTimes"],
    measure: (year) => {
      const wait = year.flow.firstReviewWait;
      if (wait === undefined || sum(wait.bins.map((bin) => bin.count)) < MIN_SAMPLE)
        return;
      const median = medianOf(wait.bins);
      return earnedIf(median?.toHours !== undefined && median.toHours <= 24);
    }
  },
  {
    id: "many-hands",
    name: "Many Hands",
    card: "pull-requests",
    levels: ladder(2, 3, 5, 7, 10),
    measure: (year) => new Set(year.repoRows.filter((row) => row.prsMerged > 0).map((row) => row.repo)).size
  }
];

// packages/core/src/trophies/rhythm.ts
var RHYTHM_TROPHIES = [
  {
    id: "night-owl",
    name: "Night Owl",
    card: "rhythm",
    needs: ["timezone"],
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => sum(year.patterns.byHour.slice(0, 5))
  },
  {
    id: "early-bird",
    name: "Early Bird",
    card: "rhythm",
    needs: ["timezone"],
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => sum(year.patterns.byHour.slice(5, 8))
  },
  {
    id: "nine-to-five",
    name: "Nine to Five",
    card: "rhythm",
    needs: ["timezone"],
    measure: (year) => {
      const commits = sum(year.patterns.byHour);
      if (commits < MIN_SAMPLE)
        return;
      const office = sum(year.patterns.byWeekdayHour.slice(0, 5).map((hours) => sum(hours.slice(9, 17))));
      return earnedIf(office >= 0.8 * commits);
    }
  },
  {
    id: "deep-work",
    name: "Deep Work",
    card: "rhythm",
    levels: ladder(3, 5, 10, 25, 50),
    measure: (year) => countIn(year.sessions.lengths, (bin) => bin.from > 120)
  },
  {
    id: "quick-fix",
    name: "Quick Fix",
    card: "rhythm",
    levels: ladder(5, 10, 25, 50, 100),
    measure: (year) => countIn(year.sessions.lengths, (bin) => bin.to !== undefined && bin.to < 30)
  },
  {
    id: "every-day-of-the-week",
    name: "Every Day of the Week",
    card: "rhythm",
    needs: ["timezone"],
    measure: (year) => {
      const commits = sum(year.patterns.byWeekday);
      if (commits < MIN_SAMPLE)
        return;
      return earnedIf(year.patterns.byWeekday.every((n) => n > 0.1 * commits));
    }
  }
];

// packages/core/src/trophies/trophies.ts
var DEFINITIONS = [
  ...ACTIVITY_TROPHIES,
  ...RHYTHM_TROPHIES,
  ...PULL_REQUEST_TROPHIES,
  ...LANGUAGE_TROPHIES,
  ...COMMIT_STYLE_TROPHIES,
  ...PROJECT_TROPHIES
];
var TROPHY_IDS = DEFINITIONS.map((d) => d.id);
// packages/core/src/languages/paths.ts
var VENDOR_REWRITES = {
  "(^|/)mootools([^.]*)\\d+\\.\\d+.\\d+([^.]*)\\.js$": "(^|/)mootools[^.]*\\d\\.\\d+.\\d[^.]*\\.js$"
};
var MAX_CHECKED_PATH = 1024;
var VENDORED = linguist_languages_default.vendored.map((pattern) => new RegExp(VENDOR_REWRITES[pattern] ?? pattern));
var GENERATED = {
  xcode_file: /\.(nib|xcworkspacedata|xcuserstate)$/,
  intellij_file: /(?:^|\/)\.idea\//,
  generated_graphql_relay: /__generated__\//,
  generated_net_designer_file: /\.designer\.(cs|vb)$/i,
  generated_net_specflow_feature_file: /\.feature\.cs$/i,
  cocoapods: /(^Pods|\/Pods)\//,
  carthage_build: /(^|\/)Carthage\/Build\//,
  composer_lock: /composer\.lock/,
  cargo_lock: /Cargo\.lock/,
  cargo_orig: /Cargo\.toml\.orig/,
  deno_lock: /deno\.lock/,
  flake_lock: /(^|\/)flake\.lock$/,
  bazel_lock: /(^|\/)MODULE\.bazel\.lock$/,
  node_modules: /node_modules\//,
  go_vendor: /vendor\/((?!-)[-0-9A-Za-z]+(?<!-)\.)+(com|edu|gov|in|me|net|org|fm|io)/,
  go_lock: /(Gopkg|glide)\.lock/,
  package_resolved: /Package\.resolved/,
  poetry_lock: /poetry\.lock/,
  pdm_lock: /pdm\.lock/,
  uv_lock: /uv\.lock/,
  pixi_lock: /pixi\.lock/,
  esy_lock: /(^|\/)(\w+\.)?esy.lock$/,
  npm_shrinkwrap_or_package_lock: /npm-shrinkwrap\.json|package-lock\.json/,
  pnpm_lock: /pnpm-lock\.yaml/,
  bun_lock: /(?:^|\/)bun\.lockb?$/,
  terraform_lock: /(?:^|\/)\.terraform\.lock\.hcl$/,
  generated_yarn_plugnplay: /(^|\/)\.pnp\..*$/,
  godeps: /Godeps\//,
  generated_by_zephir: /.\.zep\.(?:c|h|php)$/,
  htmlcov: /(?:^|\/)htmlcov\//,
  source_map: /(\.css|\.js)\.map$/i,
  pipenv_lock: /Pipfile\.lock/,
  gradle_wrapper: /(?:^|\/)gradlew(?:\.bat)?$/i,
  maven_wrapper: /(?:^|\/)mvnw(?:\.cmd)?$/i,
  mise_lock: /(?:^|\/)mise(?:\.[^/]+)?\.lock$/,
  secrets_baseline: /(?:^|\/)\.secrets\.baseline$/,
  julia_manifest: /(?:^|\/)(Julia)?Manifest(-v\d+\.\d+)?\.toml$/,
  generated_pascal_tlb: /_tlb\.pas$/i,
  generated_sqlx_query: /(?:^|\/)\.sqlx\/query-[a-f\d]{64}\.json$/
};
var LOCKFILES = [
  "yarn.lock",
  "Gemfile.lock",
  "mix.lock",
  "pubspec.lock",
  "packages.lock.json",
  "go.sum",
  "gradle.lockfile",
  "Podfile.lock",
  "shard.lock"
];
var LOCKFILE_NAMES = new Set(LOCKFILES);
function skippedPath(path) {
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (LOCKFILE_NAMES.has(base))
    return "lockfile";
  if (path.length > MAX_CHECKED_PATH)
    return;
  if (Object.values(GENERATED).some((pattern) => pattern.test(path)))
    return "generated";
  if (VENDORED.some((pattern) => pattern.test(path)))
    return "vendored";
  return;
}
// packages/core/src/languages/test-paths.ts
var TEST_DIRECTORIES = new Set(["test", "tests", "__tests__", "spec", "specs", "e2e", "testing"]);
var TEST_FILE_NAMES = [
  /\.(?:test|spec)\.[a-z0-9]+$/i,
  /_test\.[a-z0-9]+$/i,
  /^test_[^/]*\.py$/i,
  /_spec\.rb$/i,
  /(?:Test|Tests)\.(?:java|kt|kts|scala|cs|swift|php)$/
];
function isTestPath(path) {
  if (path.length > MAX_CHECKED_PATH)
    return false;
  const segments = path.split("/");
  const name = segments.at(-1) ?? "";
  if (segments.slice(0, -1).some((segment) => TEST_DIRECTORIES.has(segment.toLowerCase())))
    return true;
  return TEST_FILE_NAMES.some((pattern) => pattern.test(name));
}
// packages/core/src/publish/collected.ts
var ACTIVITY_FIELDS = [
  "commits",
  "prsOpened",
  "prsMerged",
  "reviews",
  "issuesOpened",
  "linesAdded",
  "linesRemoved",
  "importedAdded",
  "importedRemoved"
];
var LINE_FIELDS = [
  "linesAdded",
  "linesRemoved",
  "importedAdded",
  "importedRemoved"
];
function emptyCommitStyle() {
  return {
    commitHours: {},
    commitTypes: {},
    commitSizes: Array(COMMIT_SIZE_BINS.length).fill(0),
    subjectLengths: Array(SUBJECT_LENGTH_BINS.length).fill(0)
  };
}
function addCommitStyle(into, from) {
  for (const [hour, n] of Object.entries(from.commitHours)) {
    into.commitHours[hour] = (into.commitHours[hour] ?? 0) + n;
  }
  for (const [type, n] of Object.entries(from.commitTypes)) {
    into.commitTypes[type] = (into.commitTypes[type] ?? 0) + n;
  }
  from.commitSizes.forEach((n, bin) => {
    into.commitSizes[bin] = (into.commitSizes[bin] ?? 0) + n;
  });
  from.subjectLengths.forEach((n, bin) => {
    into.subjectLengths[bin] = (into.subjectLengths[bin] ?? 0) + n;
  });
}
var EXTRA_COUNTS = ["releases", "testLines"];
function emptyActivity() {
  return {
    commits: 0,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
    linesAdded: 0,
    linesRemoved: 0,
    importedAdded: 0,
    importedRemoved: 0
  };
}
function ownerOf(name) {
  return name.split("/")[0] ?? "";
}
function shortName(name) {
  return name.split("/").at(-1) ?? name;
}
// packages/core/src/publish/exposure.ts
function planExposure(collected, settings) {
  const named = new Set(settings.namedRepos);
  const anonymous = new Map(settings.anonymousRows.map((row) => [row.id, row]));
  const rows = [];
  const anonymousShow = new Map;
  for (const repo of collected.repos) {
    const row = anonymous.get(repo.id);
    if (!repo.private) {
      rows.push({ id: repo.id, row: { kind: "public", name: repo.name } });
    } else if (named.has(repo.id)) {
      rows.push({ id: repo.id, row: { kind: "named", name: repo.name } });
    } else if (row !== undefined) {
      rows.push({ id: repo.id, row: { kind: "anonymous", name: anonymousLabel(row.number) } });
      anonymousShow.set(repo.id, row.show);
    }
  }
  const order = { public: 0, named: 1, anonymous: 2 };
  rows.sort((a, b) => order[a.row.kind] - order[b.row.kind] || compareText(a.row.name, b.row.name));
  const shown = new Map;
  rows.forEach(({ id, row }, index) => {
    const key = `r${index + 1}`;
    shown.set(id, row.kind === "anonymous" ? { key, kind: "anonymous", name: row.name } : { key, ...row });
  });
  return { shown, anonymousShow };
}
function compareText(a, b) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
// packages/core/src/publish/leak-shape.ts
function unnamedPrivateRepos(collected, config) {
  const named = new Set(config.named.repos);
  return collected.repos.filter((r) => r.private && !named.has(r.id));
}
function unlistedPrivateRepos(collected, config) {
  const listed = new Set([
    ...config.private.anonymousRows.map((row) => row.id),
    ...config.groups.flatMap((g) => g.repos)
  ]);
  return unnamedPrivateRepos(collected, config).filter((r) => !listed.has(r.id));
}
function checkShape(collected, config, file, path = "tallied.json") {
  const violations = [];
  const add = (rule) => violations.push({ rule, path });
  const unnamed = unnamedPrivateRepos(collected, config);
  const unnamedIds = new Set(unnamed.map((r) => r.id));
  const rows = config.private.anonymousRows.filter((row) => unnamedIds.has(row.id));
  const showByNumber = new Map(rows.map((row) => [row.number, row.show]));
  const unnamedNames = new Set(unnamed.map((r) => r.name.toLowerCase()));
  const labelsSeen = new Set;
  const countsOnlyKeys = new Set;
  const noLanguageKeys = new Set;
  let reachShown = false;
  for (const row of file.repos) {
    let valid;
    if (row.kind === "anonymous") {
      const n = anonymousLabelNumber(row.name) ?? 0;
      valid = showByNumber.has(n) && !labelsSeen.has(n);
      if (["stars", "forks", "created"].some((field) => (field in row)))
        reachShown = true;
      labelsSeen.add(n);
      const show = showByNumber.get(n);
      if (show === "counts")
        countsOnlyKeys.add(row.key);
      if (show === "counts" || show === "lines")
        noLanguageKeys.add(row.key);
    } else {
      valid = !unnamedNames.has(row.name.toLowerCase());
    }
    if (!valid)
      add("row-not-opted-in");
  }
  const keys = new Set(file.repos.map((r) => r.key));
  if (file.repoDays.some((r) => !keys.has(r.repo)))
    add("row-not-opted-in");
  if (file.privateRepos !== undefined && !config.private.showCount)
    add("private-count");
  const showsMore = (r) => countsOnlyKeys.has(r.repo) && (LINE_FIELDS.some((field) => (field in r)) || ("commitSizes" in r) || ("prSizes" in r) || ("testLines" in r)) || noLanguageKeys.has(r.repo) && ("languages" in r);
  if (reachShown || file.repoDays.some(showsMore))
    add("anonymous-row-shows-more");
  const publicNames = new Set(collected.repos.filter((r) => !r.private).map((r) => r.name.toLowerCase()));
  const publicKeys = new Set(file.repos.filter((r) => r.kind !== "anonymous" && publicNames.has(r.name.toLowerCase())).map((r) => r.key));
  const firstReviews = (r) => ("prFirstReviewHours" in r);
  if (!config.firstReviewTimes && file.days.some(firstReviews) || file.repoDays.some((r) => firstReviews(r) && (!config.firstReviewTimes || !publicKeys.has(r.repo)))) {
    add("first-review-times");
  }
  const names = [
    ...file.days.flatMap((r) => r.languages.map((l) => l.name)),
    ...file.repoDays.flatMap((r) => (r.languages ?? []).map((l) => l.name))
  ];
  if (names.some((name) => !isPublishableLanguage(name)))
    add("language-not-known");
  return violations;
}
// packages/core/src/schema/data-file.ts
var RepoKey = String2({
  pattern: "^r[1-9][0-9]{0,4}$",
  description: "A repo's key within this file (r1, r2, ...)."
});
var LanguageLines = _Object_({
  name: LanguageName,
  added: Count,
  removed: Count
}, { additionalProperties: false });
var Languages = _Array_(LanguageLines, { maxItems: 200 });
var counts = {
  commits: Count,
  prsOpened: Count,
  prsMerged: Count,
  reviews: Count,
  issuesOpened: Count
};
var lines = { linesAdded: Count, linesRemoved: Count, importedAdded: Count, importedRemoved: Count };
var activity = { ...counts, ...lines };
var CommitHours = Record(String2({ pattern: "^(?:[0-9]|1[0-9]|2[0-3])$" }), Count, {
  additionalProperties: false,
  description: `Commits by hour of the day in the file's time zone, keyed "0" to "23"; an hour with none is left out.`
});
var CommitTypes = _Object_(Object.fromEntries(COMMIT_TYPE_KEYS.map((type) => [type, Optional(Count)])), {
  additionalProperties: false,
  description: "Commits by Conventional Commit type, none for any other subject and every merge; a type with no commits is left out."
});
var CommitSizes = _Array_(Count, {
  minItems: COMMIT_SIZE_BINS.length,
  maxItems: COMMIT_SIZE_BINS.length,
  description: `Non-merge commits by counted lines changed (a commit with none is in no bin): ${COMMIT_SIZE_BIN_TEXT}.`
});
var SubjectLengths = _Array_(Count, {
  minItems: SUBJECT_LENGTH_BINS.length,
  maxItems: SUBJECT_LENGTH_BINS.length,
  description: `Non-merge commits by subject length in characters: ${SUBJECT_LENGTH_BIN_TEXT}. Only the bin is kept, never the subject.`
});
var SessionLengths = _Array_(Count, {
  minItems: SESSION_LENGTH_BINS.length,
  maxItems: SESSION_LENGTH_BINS.length,
  description: `Those sessions by length, from first commit to last: ${SESSION_LENGTH_BIN_TEXT}.`
});
var binRecord = (count, description) => Record(String2({ pattern: `^[0-${count - 1}]$` }), Count, { additionalProperties: false, description });
var prCounts = {
  prsClosed: Optional(Integer({ ...COUNT_BOUNDS, description: "The user's PRs closed without merging." })),
  prMergeHours: Optional(binRecord(DURATION_HOUR_BINS.length, `The user's PRs merged, by hours from opening to merge, keyed by bin: ${DURATION_HOUR_BIN_TEXT}.`)),
  prFirstReviewHours: Optional(binRecord(DURATION_HOUR_BINS.length, `The user's PRs first reviewed by someone else, by hours from becoming ready, keyed by bin: ${DURATION_HOUR_BIN_TEXT}. A collaborator's timing: present only with settings.firstReviewTimes, and never in a private repo's own rows.`)),
  reviewOutcomes: Optional(_Object_(Object.fromEntries(REVIEW_OUTCOMES.map((outcome) => [outcome, Optional(Count)])), { additionalProperties: false, description: "The user's reviews by outcome." })),
  reviewComments: Optional(Integer({ ...COUNT_BOUNDS, description: "Comments in the user's reviews." })),
  reviewResponseHours: Optional(binRecord(DURATION_HOUR_BINS.length, `The user's first reviews of PRs, by hours from the PR becoming ready, keyed by bin: ${DURATION_HOUR_BIN_TEXT}.`))
};
var PrSizes = _Array_(Count, {
  minItems: COMMIT_SIZE_BINS.length,
  maxItems: COMMIT_SIZE_BINS.length,
  description: `The user's PRs opened, by lines added plus removed (a PR with none is in no bin): ${COMMIT_SIZE_BIN_TEXT}.`
});
var Releases = Integer({
  ...COUNT_BOUNDS,
  description: "Releases the user published, in repos a source owns; left out of a row with none."
});
var TestLines = Integer({
  ...COUNT_BOUNDS,
  description: "Of linesAdded plus linesRemoved, the lines in test files (test directories, and files named like tests); left out of a row with none."
});
var commitCounts = {
  commitHours: CommitHours,
  commitTypes: CommitTypes,
  subjectLengths: SubjectLengths,
  sessions: Integer({
    ...COUNT_BOUNDS,
    description: `Sessions starting this day: runs of commits with no gap over ${SESSION_GAP_MINUTES} minutes.`
  }),
  sessionMinutes: Integer({
    ...COUNT_BOUNDS,
    description: "The minutes from each of those sessions' first commit to its last, summed."
  }),
  sessionLengths: SessionLengths
};
var GroupDay = _Object_({
  date: IsoDate,
  group: Union([GroupLabel, Null()], { description: "A group's label, or null for all groups together." }),
  ...activity,
  ...commitCounts,
  commitSizes: CommitSizes,
  ...prCounts,
  prSizes: Optional(PrSizes),
  releases: Optional(Releases),
  testLines: Optional(TestLines),
  languages: Languages
}, { additionalProperties: false });
var RepoDay = _Object_({
  date: IsoDate,
  repo: RepoKey,
  ...counts,
  linesAdded: Optional(Count),
  linesRemoved: Optional(Count),
  importedAdded: Optional(Count),
  importedRemoved: Optional(Count),
  ...commitCounts,
  commitSizes: Optional(CommitSizes),
  ...prCounts,
  prSizes: Optional(PrSizes),
  releases: Optional(Releases),
  testLines: Optional(TestLines),
  languages: Optional(Languages)
}, { additionalProperties: false });
var Repo = Union([
  _Object_({
    key: RepoKey,
    kind: Enum(["public", "named"], { description: "A public repo, or a private one the user named." }),
    name: PublicRepoName,
    stars: Optional(Integer({ ...COUNT_BOUNDS, description: "Its stars when the file was made." })),
    forks: Optional(Integer({ ...COUNT_BOUNDS, description: "Its forks when the file was made." })),
    created: Optional(String2({ pattern: ISO_DATE_PATTERN, description: "The day it was created, in the file's time zone." }))
  }, { additionalProperties: false }),
  _Object_({
    key: RepoKey,
    kind: Literal("anonymous"),
    name: String2({ pattern: ANONYMOUS_LABEL_PATTERN })
  }, { additionalProperties: false })
]);
var ApprovedSettings = _Object_({
  sources: _Array_(_Object_({ label: SourceLabel, kind: Literal("github"), secret: SourceSecret }, { additionalProperties: false }), { maxItems: 99 }),
  groups: _Array_(_Object_({ label: GroupLabel }, { additionalProperties: false }), { maxItems: 20 }),
  anonymousRows: _Array_(_Object_({ id: RepoNodeId, number: AnonymousNumber, show: AnonymousShow }, { additionalProperties: false }), { maxItems: 500 }),
  namedRepos: _Array_(RepoNodeId, { maxItems: 500 }),
  namedOwners: _Array_(OwnerLogin, { maxItems: 100 }),
  showCount: Boolean2(),
  firstReviewTimes: Boolean2()
}, { additionalProperties: false });
var DataFileSchema = _Object_({
  schemaVersion: SchemaVersion,
  generatedAt: IsoDateTime,
  timezone: TimeZone,
  timezoneSet: Boolean2({
    description: "Whether tallied.yml sets timezone; false while the file counts in the UTC default."
  }),
  settings: ApprovedSettings,
  privateRepos: Optional(Integer({
    minimum: 0,
    maximum: 1e6,
    description: "How many private repos were counted; present only when settings.showCount is true."
  })),
  followers: Optional(Integer({ ...COUNT_BOUNDS, description: "The user's followers when the file was made." })),
  repos: _Array_(Repo, { maxItems: 5000 }),
  days: _Array_(GroupDay, { maxItems: 400000 }),
  repoDays: _Array_(RepoDay, { maxItems: 2000000 })
}, {
  additionalProperties: false,
  title: "Tallied data file",
  description: "tallied.json: daily activity by group and by shown repo, as published."
});

// packages/core/src/publish/leak-text.ts
var WORD = "a-z0-9_-";
function scanText(files, terms) {
  const checks = buildChecks(terms, false);
  const dataFileChecks = terms.dataFileKeys === undefined ? checks : buildChecks(terms, true);
  const violations = [];
  for (const file of files) {
    const variants = readings(file.text).map((original) => ({ original, lower: original.toLowerCase() }));
    for (const check of file.path === terms.dataFileKeys?.path ? dataFileChecks : checks) {
      for (const { original, lower } of variants) {
        const text = check.caseSensitive ? original : lower;
        const at = text.search(check.pattern);
        if (at >= 0) {
          violations.push({ rule: check.rule, path: file.path, line: lineOf(text, at) });
          break;
        }
      }
    }
  }
  return violations;
}
function buildChecks(terms, inDataFile) {
  const published = new Set(terms.publishedWords.map((w) => w.toLowerCase()));
  const keys = new Set(inDataFile ? (terms.dataFileKeys?.keys ?? []).map((w) => w.toLowerCase()) : []);
  const repoWords = [];
  const keyWords = [];
  for (const full of terms.privateRepoNames) {
    const short = shortName(full).toLowerCase();
    repoWords.push(full);
    if (published.has(short))
      continue;
    (keys.has(short) ? keyWords : repoWords).push(short);
  }
  const checks = [];
  const notAsKey = notAsJsonKey(keyWords);
  if (notAsKey !== undefined)
    checks.push({ rule: "private-repo-name", caseSensitive: false, pattern: notAsKey });
  const add = (rule, words, wholeWord, caseSensitive = false) => {
    const pattern = alternation(words, wholeWord, caseSensitive);
    if (pattern !== undefined)
      checks.push({ rule, caseSensitive, pattern });
  };
  add("private-repo-name", repoWords, true);
  add("private-repo-id", terms.privateRepoNodeIds, false, true);
  const numbers = terms.privateRepoDatabaseIds.map(String);
  if (numbers.length > 0) {
    checks.push({
      rule: "private-repo-id",
      caseSensitive: true,
      pattern: new RegExp(`(?<![0-9])(?:${[...new Set(numbers)].join("|")})(?![0-9])`)
    });
  }
  add("unnamed-owner", terms.unnamedOwners.map((o) => o.login), true);
  add("unnamed-owner", terms.unnamedOwners.flatMap((o) => o.nodeId === undefined ? [] : [o.nodeId]), false, true);
  const cut = cutPrefixes([...repoWords, ...keyWords, ...terms.unnamedOwners.map((o) => o.login)]);
  if (cut !== undefined)
    checks.push({ rule: "cut-name", caseSensitive: false, pattern: cut });
  add("email", terms.emails, false);
  add("forbidden-term", terms.forbidden ?? [], false);
  return checks;
}
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}
var CUT_PREFIX_MIN = 4;
function cutPrefixes(words) {
  const bodies = [...new Set(words.map((w) => w.toLowerCase()))].flatMap((word) => {
    const chars = Array.from(word);
    if (chars.length <= CUT_PREFIX_MIN)
      return [];
    const rest = chars.slice(CUT_PREFIX_MIN, -1);
    const tail = rest.reduceRight((inner, c) => `(?:${escapeRegExp(c)}${inner})?`, "");
    return [chars.slice(0, CUT_PREFIX_MIN).map(escapeRegExp).join("") + tail];
  });
  if (bodies.length === 0)
    return;
  return new RegExp(`(?<![${WORD}])(?:${bodies.join("|")})\\s*(?:…|\\.{3})`, "u");
}
function alternation(words, wholeWord, caseSensitive) {
  const unique = [...new Set(words.filter((w) => w !== "").map((w) => caseSensitive ? w : w.toLowerCase()))];
  if (unique.length === 0)
    return;
  const body = unique.sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
  return wholeWord ? new RegExp(`(?<![${WORD}])(?:${body})(?![${WORD}])`) : new RegExp(`(?:${body})`);
}
function notAsJsonKey(words) {
  const any = alternation(words, false, false);
  if (any === undefined)
    return;
  const body = any.source;
  return new RegExp(`(?<!["${WORD}])${body}(?![${WORD}])|(?<=")${body}(?![${WORD}])(?!"\\s*:)`);
}
function readings(text) {
  return [...new Set([text, ...[jsonUnescaped, urlDecoded, entitiesDecoded].map((decode) => repeated(decode, text))])];
}
function repeated(decode, text) {
  let current = text;
  for (let round = 0;round < 4; round++) {
    const next = decode(current);
    if (next === current)
      break;
    current = next;
  }
  return current;
}
function jsonUnescaped(text) {
  return text.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))).replace(/\\([/\\"])/g, "$1");
}
function urlDecoded(text) {
  return text.replace(/(?:%[0-9a-fA-F]{2})+/g, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return decodePartly(run);
    }
  });
}
function decodePartly(run) {
  const bytes = run.match(/%[0-9a-fA-F]{2}/g) ?? [];
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    let decoded;
    let used = 1;
    for (let n = Math.min(4, bytes.length - i);n >= 1 && decoded === undefined; n--) {
      try {
        decoded = decodeURIComponent(bytes.slice(i, i + n).join(""));
        used = n;
      } catch {}
    }
    out += decoded ?? bytes[i];
    i += used;
  }
  return out;
}
function entitiesDecoded(text) {
  const named = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    sol: "/",
    period: ".",
    hellip: "…",
    mldr: "…"
  };
  return text.replace(/&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, body) => {
    if (!body.startsWith("#"))
      return named[body] ?? whole;
    const code = /^#[xX]/.test(body) ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
    return code <= 1114111 ? String.fromCodePoint(code) : whole;
  });
}
function lineOf(text, index) {
  let line = 1;
  for (let i = 0;i < index; i++)
    if (text.charCodeAt(i) === 10)
      line++;
  return line;
}

// packages/core/src/publish/leak-test.ts
var DATA_FILE_NAME = "tallied.json";
function leakTest(input) {
  const { collected, config } = input;
  const file = input.dataFile;
  const unnamed = unnamedPrivateRepos(collected, config);
  const unnamedIds = new Set(unnamed.map((r) => r.id));
  const privateRepoNames = unnamed.map((r) => r.name);
  const shownRepos = collected.repos.filter((r) => !unnamedIds.has(r.id));
  const shownOwners = new Set([...shownRepos.map((r) => ownerOf(r.name)), ...config.named.owners, input.talliedOwner ?? ""].map((o) => o.toLowerCase()));
  const ownerIds = new Map;
  for (const r of unnamed) {
    const login = ownerOf(r.name);
    if (login === "" || shownOwners.has(login.toLowerCase()))
      continue;
    ownerIds.set(login, ownerIds.get(login) ?? r.ownerId);
  }
  const derivedOwners = [...ownerIds].map(([login, nodeId]) => nodeId === undefined ? { login } : { login, nodeId });
  const unlisted = unlistedPrivateRepos(collected, config);
  const privateRepoNodeIds = unlisted.map((r) => r.id);
  const privateRepoDatabaseIds = unlisted.flatMap((r) => r.databaseId === undefined ? [] : [r.databaseId]);
  const publishedWords = [
    ...shownRepos.map((r) => shortName(r.name)),
    ...config.groups.map((g) => g.label),
    ...config.sources.map((s) => s.label),
    ...collected.timezone.split("/"),
    ...collected.days.flatMap((d) => d.languages.map((l) => l.name)).filter(isKnownLanguage),
    OTHER_LANGUAGE,
    ...ANONYMOUS_LABEL_WORDS,
    ...DATA_FILE_WORDS
  ];
  return [
    ...scanText(input.files, {
      ...input.terms,
      unnamedOwners: [...input.terms.unnamedOwners, ...derivedOwners],
      privateRepoNames,
      privateRepoNodeIds,
      privateRepoDatabaseIds,
      publishedWords,
      dataFileKeys: { path: input.dataFilePath ?? DATA_FILE_NAME, keys: DATA_FILE_KEYS }
    }),
    ...checkShape(collected, config, file)
  ];
}
var ANONYMOUS_LABEL_WORDS = ANONYMOUS_LABEL_PREFIX.toLowerCase().split(" ");
var { values: DATA_FILE_WORDS, keys: DATA_FILE_KEYS } = schemaWords(DataFileSchema);
function schemaWords(schema) {
  const words = new Set;
  const keys = new Set;
  const visit = (node) => {
    if (Array.isArray(node)) {
      for (const item of node)
        visit(item);
      return;
    }
    if (typeof node !== "object" || node === null)
      return;
    const record = node;
    if (typeof record.properties === "object" && record.properties !== null) {
      for (const key of Object.keys(record.properties))
        keys.add(key);
    }
    if (typeof record.const === "string")
      words.add(record.const);
    if (Array.isArray(record.enum)) {
      for (const value of record.enum)
        if (typeof value === "string")
          words.add(value);
    }
    for (const value of Object.values(record))
      visit(value);
  };
  visit(schema);
  return { values: [...words], keys: [...keys] };
}
// packages/core/src/publish/group-by.ts
function groupBy(items, key) {
  const map = new Map;
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list === undefined)
      map.set(k, [item]);
    else
      list.push(item);
  }
  return map;
}

// packages/core/src/publish/publish.ts
var COUNT_FIELDS2 = ACTIVITY_FIELDS.filter((f) => !LINE_FIELDS.includes(f));
function publish(collected, config) {
  const exposure = planExposure(collected, {
    anonymousRows: config.private.anonymousRows,
    namedRepos: config.named.repos
  });
  const groupsOf = new Map(collected.repos.map((r) => [r.id, new Set(r.groups)]));
  const reposById = new Map(collected.repos.map((r) => [r.id, r]));
  const dayOf = dayFormatter(collected.timezone);
  for (const d of collected.days) {
    if (!groupsOf.has(d.repo))
      throw new Error(`Collected activity on ${d.date} names a repo that wasn't collected`);
  }
  const byDate = sortedEntries(groupBy(collected.days, (d) => d.date));
  const inGroup = (label) => (r) => groupsOf.get(r.repo)?.has(label) === true;
  const allSessions = sessionsOf(collected.days);
  const groupSessions = new Map(config.groups.map((g) => [g.label, sessionsOf(collected.days.filter(inGroup(g.label)))]));
  const repoSessions = new Map([...groupBy(collected.days, (d) => d.repo).entries()].map(([repo, rows]) => [repo, sessionsOf(rows)]));
  const days = [];
  for (const [date, rows] of byDate) {
    pushIfActive(days, {
      date,
      group: null,
      ...totals(rows, config.firstReviewTimes),
      ...sessionsOn(allSessions, date)
    });
    for (const group of config.groups) {
      const members = rows.filter(inGroup(group.label));
      pushIfActive(days, {
        date,
        group: group.label,
        ...totals(members, config.firstReviewTimes),
        ...sessionsOn(groupSessions.get(group.label), date)
      });
    }
  }
  const repoDays = [];
  for (const [date, rows] of byDate) {
    for (const row of rows) {
      const shown = exposure.shown.get(row.repo);
      if (shown === undefined)
        continue;
      const counts = Object.fromEntries(COUNT_FIELDS2.map((field) => [field, row[field]]));
      const lines = Object.fromEntries(LINE_FIELDS.map((field) => [field, row[field]]));
      const shows = SHOW_LEVEL_FIELDS[exposure.anonymousShow.get(row.repo) ?? "everything"];
      pushIfActive(repoDays, {
        date,
        repo: shown.key,
        ...counts,
        ...shows.lines ? lines : {},
        commitHours: { ...row.commitHours },
        commitTypes: { ...row.commitTypes },
        subjectLengths: [...row.subjectLengths],
        ...sessionsOn(repoSessions.get(row.repo), date),
        ...shows.lines ? { commitSizes: [...row.commitSizes] } : {},
        ...prFlowOf([row], {
          sizes: shows.lines,
          firstReviews: firstReviewsPublished(config.firstReviewTimes, shown.kind)
        }),
        ...releasesAndTestLinesOf([row], { testLines: shows.lines }),
        ...shows.languages ? { languages: publishedLanguages([row]) } : {}
      });
    }
  }
  repoDays.sort((a, b) => compare2(a.date, b.date) || keyNumber(a.repo) - keyNumber(b.repo));
  const file = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: collected.generatedAt,
    timezone: collected.timezone,
    timezoneSet: config.timezone !== undefined,
    settings: {
      sources: config.sources.map((s) => ({ label: s.label, kind: s.kind, secret: s.secret })),
      groups: config.groups.map((g) => ({ label: g.label })),
      anonymousRows: config.private.anonymousRows.map((row) => ({ id: row.id, number: row.number, show: row.show })),
      namedRepos: [...config.named.repos],
      namedOwners: [...config.named.owners],
      showCount: config.private.showCount,
      firstReviewTimes: config.firstReviewTimes
    },
    repos: [...exposure.shown.entries()].map(([id, shown]) => withReach(shown, reposById.get(id), dayOf)),
    days,
    repoDays,
    ...collected.followers === undefined ? {} : { followers: collected.followers }
  };
  if (config.private.showCount) {
    return { ...file, privateRepos: collected.repos.filter((r) => r.private).length };
  }
  return file;
}
function totals(rows, firstReviewTimes) {
  const figures = emptyActivity();
  const style = emptyCommitStyle();
  for (const row of rows) {
    for (const field of ACTIVITY_FIELDS)
      figures[field] += row[field];
    addCommitStyle(style, row);
  }
  return {
    ...figures,
    ...style,
    ...prFlowOf(rows, { sizes: true, firstReviews: firstReviewsPublished(firstReviewTimes, undefined) }),
    ...releasesAndTestLinesOf(rows, { testLines: true }),
    languages: publishedLanguages(rows)
  };
}
function releasesAndTestLinesOf(rows, include) {
  let counts = {};
  for (const row of rows)
    counts = addCounts(counts, row, EXTRA_COUNTS);
  const { testLines, ...rest } = counts;
  return { ...rest, ...include.testLines && testLines !== undefined ? { testLines } : {} };
}
function prFlowOf(rows, include) {
  let flow = {};
  for (const row of rows)
    flow = addPrFlow(flow, row);
  const { prSizes, prFirstReviewHours, ...rest } = flow;
  return {
    ...rest,
    ...include.sizes && prSizes !== undefined ? { prSizes: [...prSizes] } : {},
    ...include.firstReviews && prFirstReviewHours !== undefined ? { prFirstReviewHours } : {}
  };
}
function sessionsOf(rows) {
  return sessionsByDate(rows.flatMap((row) => row.commitTimes.map((at) => ({ date: row.date, at }))));
}
function sessionsOn(sessions, date) {
  const day = sessions?.get(date);
  return {
    sessions: day?.sessions ?? 0,
    sessionMinutes: day?.minutes ?? 0,
    sessionLengths: [...day?.lengths ?? emptySessionLengths()]
  };
}
function publishedLanguages(rows) {
  return sumLanguageLines(rows.map((row) => row.languages), publishedLanguage);
}
function pushIfActive(list, row) {
  if (Object.values(row).some(hasActivity))
    list.push(row);
}
function hasActivity(value) {
  if (typeof value === "number")
    return value > 0;
  if (Array.isArray(value))
    return value.some(hasActivity);
  if (typeof value === "object" && value !== null)
    return Object.values(value).some(hasActivity);
  return false;
}
function sortedEntries(map) {
  return [...map.entries()].sort(([a], [b]) => compare2(a, b));
}
function compare2(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function keyNumber(key) {
  return Number(key.slice(1));
}
function withReach(shown, repo, dayOf) {
  if (shown.kind === "anonymous" || repo === undefined)
    return shown;
  const created = repo.createdAt === undefined ? undefined : dayOf(repo.createdAt);
  return {
    ...shown,
    ...repo.stars === undefined ? {} : { stars: repo.stars },
    ...repo.forks === undefined ? {} : { forks: repo.forks },
    ...created === undefined ? {} : { created }
  };
}
// packages/core/src/publish/widening.ts
function wideningChanges(config, approved) {
  const ok = approvedLookup(approved);
  const changes = [];
  config.sources.forEach((source, i) => {
    if (!ok.source(source))
      changes.push({ kind: "source", path: `/sources/${i}` });
  });
  config.named.repos.forEach((id, i) => {
    if (!ok.repos.has(id))
      changes.push({ kind: "named-repo", path: `/named/repos/${i}` });
  });
  config.named.owners.forEach((login, i) => {
    if (!ok.owner(login))
      changes.push({ kind: "named-owner", path: `/named/owners/${i}` });
  });
  config.private.anonymousRows.forEach((row, i) => {
    const path = `/private/anonymousRows/${i}`;
    const was = ok.rows.get(row.id);
    if (was === undefined)
      changes.push({ kind: "anonymous-row", path, show: row.show });
    else if (rank(row.show) > rank(was))
      changes.push({ kind: "anonymous-show", path, from: was, to: row.show });
  });
  if (config.private.showCount && !ok.showCount)
    changes.push({ kind: "show-count", path: "/private/showCount" });
  if (config.firstReviewTimes && !ok.firstReviewTimes) {
    changes.push({ kind: "first-review-times", path: "/firstReviewTimes" });
  }
  return changes;
}
function narrowToApproved(config, approved) {
  const ok = approvedLookup(approved);
  const sources = config.sources.filter((s) => ok.source(s));
  const labels = new Set(sources.map((s) => s.label));
  return {
    ...config,
    sources,
    groups: config.groups.map((g) => ({ ...g, sources: g.sources.filter((s) => labels.has(s)) })),
    named: {
      repos: config.named.repos.filter((id) => ok.repos.has(id)),
      owners: config.named.owners.filter((login) => ok.owner(login))
    },
    private: {
      ...config.private,
      anonymousRows: config.private.anonymousRows.flatMap((row) => {
        const was = ok.rows.get(row.id);
        return was === undefined ? [] : [{ ...row, show: rank(row.show) > rank(was) ? was : row.show }];
      }),
      showCount: config.private.showCount && ok.showCount
    },
    firstReviewTimes: config.firstReviewTimes && ok.firstReviewTimes
  };
}
function approvedLookup(approved) {
  const sourceKey = (s) => `${s.label}
${s.kind}
${s.secret}`;
  const sources = new Set((approved?.sources ?? []).map(sourceKey));
  const owners = new Set((approved?.namedOwners ?? []).map((o) => o.toLowerCase()));
  return {
    source: (s) => sources.has(sourceKey(s)),
    repos: new Set(approved?.namedRepos ?? []),
    owner: (login) => owners.has(login.toLowerCase()),
    rows: new Map((approved?.anonymousRows ?? []).map((r) => [r.id, r.show])),
    showCount: approved?.showCount === true,
    firstReviewTimes: approved?.firstReviewTimes === true
  };
}
function describeChange(change) {
  switch (change.kind) {
    case "source":
      return `${change.path}: a new source`;
    case "named-repo":
      return `${change.path}: a new named repo`;
    case "named-owner":
      return `${change.path}: a new named owner`;
    case "anonymous-row":
      return `${change.path}: a new anonymous row, showing ${change.show}`;
    case "anonymous-show":
      return `${change.path}: an anonymous row raised from ${change.from} to ${change.to}`;
    case "show-count":
      return `${change.path}: the private-repo count turned on`;
    case "first-review-times":
      return `${change.path}: first-review times, a collaborator's timing, turned on`;
  }
}
function rank(level) {
  return ANONYMOUS_SHOW_LEVELS.indexOf(level);
}
// node_modules/.bun/yaml@2.9.1/node_modules/yaml/dist/index.js
var composer = require_composer();
var Document = require_Document();
var Schema = require_Schema();
var errors4 = require_errors();
var Alias = require_Alias();
var identity = require_identity();
var Pair = require_Pair();
var Scalar = require_Scalar();
var YAMLMap = require_YAMLMap();
var YAMLSeq = require_YAMLSeq();
var cst = require_cst();
var lexer = require_lexer();
var lineCounter = require_line_counter();
var parser = require_parser();
var publicApi = require_public_api();
var visit = require_visit();
var $Composer = composer.Composer;
var $Document = Document.Document;
var $Schema = Schema.Schema;
var $YAMLError = errors4.YAMLError;
var $YAMLParseError = errors4.YAMLParseError;
var $YAMLWarning = errors4.YAMLWarning;
var $Alias = Alias.Alias;
var $isAlias = identity.isAlias;
var $isCollection = identity.isCollection;
var $isDocument = identity.isDocument;
var $isMap = identity.isMap;
var $isNode = identity.isNode;
var $isPair = identity.isPair;
var $isScalar = identity.isScalar;
var $isSeq = identity.isSeq;
var $Pair = Pair.Pair;
var $Scalar = Scalar.Scalar;
var $YAMLMap = YAMLMap.YAMLMap;
var $YAMLSeq = YAMLSeq.YAMLSeq;
var $Lexer = lexer.Lexer;
var $LineCounter = lineCounter.LineCounter;
var $Parser = parser.Parser;
var $parse = publicApi.parse;
var $parseAllDocuments = publicApi.parseAllDocuments;
var $parseDocument = publicApi.parseDocument;
var $stringify = publicApi.stringify;
var $visit = visit.visit;
var $visitAsync = visit.visitAsync;

// packages/core/src/schema/read-config.ts
var MAX_CONFIG_BYTES = 256 * 1024;
function readConfig(text) {
  if (new TextEncoder().encode(text).length > MAX_CONFIG_BYTES) {
    return fail("", `is larger than ${MAX_CONFIG_BYTES} bytes`);
  }
  const document = $parseDocument(text, { version: "1.2", schema: "core", uniqueKeys: true, merge: false });
  const problems = [...document.errors, ...document.warnings];
  if (problems.length > 0) {
    return {
      ok: false,
      issues: problems.map((problem) => ({ path: "", message: `YAML ${problem.code}${where(problem.linePos)}` }))
    };
  }
  let aliases = 0;
  $visit(document, (_, node) => {
    if ($isAlias(node))
      aliases += 1;
  });
  if (aliases > 0)
    return fail("", "uses YAML aliases (&anchor and *alias), which tallied.yml doesn't allow");
  const value = document.toJS({ maxAliasCount: 0 });
  const version = versionIssue(value);
  if (version !== undefined)
    return { ok: false, issues: [version] };
  const issues = schemaIssues(ConfigSchema, value);
  if (issues.length > 0)
    return { ok: false, issues };
  const config = value;
  const meaning = meaningIssues(config);
  return meaning.length > 0 ? { ok: false, issues: meaning } : { ok: true, value: resolveConfig(config) };
}
function meaningIssues(config) {
  const groups = config.groups ?? [];
  const issues = [
    ...publishingIssues({
      sources: config.sources.map((s) => s.label),
      anonymousRows: config.private?.anonymousRows ?? [],
      namedRepos: config.named?.repos ?? [],
      namedOwners: config.named?.owners ?? []
    }, {
      source: (i) => pointer3("sources", i, "label"),
      anonymousRow: (i) => pointer3("private", "anonymousRows", i, "id"),
      anonymousNumber: (i) => pointer3("private", "anonymousRows", i, "number"),
      namedRepo: (i) => pointer3("named", "repos", i),
      namedOwner: (i) => pointer3("named", "owners", i)
    }),
    ...repeatIssues(config.sources, (s) => s.secret, (i) => pointer3("sources", i, "secret"), "repeats another source's secret"),
    ...repeatIssues(groups, (g) => g.label, (i) => pointer3("groups", i, "label"), "repeats another group's label"),
    ...repeatIssues(config.cards?.trophies ?? [], (id) => id, (i) => pointer3("cards", "trophies", i), "repeats another trophy")
  ];
  for (const name of Object.keys(config.cards?.languageColorOverrides ?? {})) {
    if (!isKnownLanguage(name) && name !== OTHER_LANGUAGE) {
      issues.push({
        path: pointer3("cards", "languageColorOverrides", name),
        message: "isn't a language name Linguist gives, or Other"
      });
    }
  }
  (config.cards?.trophies ?? []).forEach((id, i) => {
    if (!TROPHY_IDS.includes(id))
      issues.push({ path: pointer3("cards", "trophies", i), message: "isn't a trophy" });
  });
  const labels = new Set(config.sources.map((s) => s.label));
  groups.forEach((group, g) => {
    const sources = group.sources ?? [];
    const repos = group.repos ?? [];
    sources.forEach((label, s) => {
      if (!labels.has(label)) {
        issues.push({ path: pointer3("groups", g, "sources", s), message: "names no source in sources" });
      }
    });
    issues.push(...repeatIssues(sources, (s) => s, (i) => pointer3("groups", g, "sources", i), "lists this source twice"));
    issues.push(...repeatIssues(repos, repoKey, (i) => pointer3("groups", g, "repos", i), "lists this repo twice"));
    if (sources.length === 0 && repos.length === 0) {
      issues.push({ path: pointer3("groups", g), message: "has no sources and no repos" });
    }
  });
  const groupNames = new Set(groupLabels(config));
  const scoped = config.cards?.scoped ?? [];
  scoped.forEach((entry, i) => {
    if ("group" in entry && !groupNames.has(entry.group)) {
      issues.push({ path: pointer3("cards", "scoped", i, "group"), message: "names no group in groups" });
    }
  });
  issues.push(...repeatIssues(scoped, (entry) => `${entry.card} ${"group" in entry ? `group ${entry.group}` : `repo ${repoKey(entry.repo)}`}`, (i) => pointer3("cards", "scoped", i), "repeats another scoped card"));
  if (config.timezone !== undefined && !isTimeZone(config.timezone)) {
    issues.push({ path: "/timezone", message: "is not a time zone this runtime knows" });
  }
  return issues;
}
function where(linePos) {
  const start = linePos?.[0];
  return start === undefined ? "" : ` at line ${start.line}, column ${start.col}`;
}
// packages/core/src/schema/read-data-file.ts
var MAX_DATA_FILE_BYTES = 64 * 1024 * 1024;
function readDataFile(text) {
  if (new TextEncoder().encode(text).length > MAX_DATA_FILE_BYTES) {
    return fail("", `is larger than ${MAX_DATA_FILE_BYTES} bytes`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError)
      return fail("", "is not valid JSON");
    throw error;
  }
  const version = versionIssue(value);
  if (version !== undefined)
    return { ok: false, issues: [version] };
  const issues = schemaIssues(DataFileSchema, value);
  if (issues.length > 0)
    return { ok: false, issues };
  const file = value;
  const meaning = meaningIssues2(file);
  return meaning.length > 0 ? { ok: false, issues: meaning } : { ok: true, value: file };
}
function meaningIssues2(file) {
  const settings = file.settings;
  const groups = new Set(settings.groups.map((g) => g.label));
  const repoKeys = new Set(file.repos.map((r) => r.key));
  const issues = [
    ...publishingIssues({ ...settings, sources: settings.sources.map((s) => s.label) }, {
      source: (i) => pointer3("settings", "sources", i, "label"),
      anonymousRow: (i) => pointer3("settings", "anonymousRows", i, "id"),
      anonymousNumber: (i) => pointer3("settings", "anonymousRows", i, "number"),
      namedRepo: (i) => pointer3("settings", "namedRepos", i),
      namedOwner: (i) => pointer3("settings", "namedOwners", i)
    }),
    ...repeatIssues(settings.groups, (g) => g.label, (i) => pointer3("settings", "groups", i), "repeats another group's label"),
    ...repeatIssues(file.repos, (r) => r.key, (i) => pointer3("repos", i, "key"), "repeats another repo's key"),
    ...repeatIssues(file.repos, (r) => repoKey(r.name), (i) => pointer3("repos", i, "name"), "repeats another repo's name"),
    ...repeatIssues(file.days, (r) => `${r.date} ${r.group ?? ""}`, (i) => pointer3("days", i), "repeats another row's date and group"),
    ...repeatIssues(file.repoDays, (r) => `${r.date} ${r.repo}`, (i) => pointer3("repoDays", i), "repeats another row's date and repo"),
    ...calendarIssues(file.days, "days"),
    ...calendarIssues(file.repoDays, "repoDays")
  ];
  if (!isCalendarDate(file.generatedAt))
    issues.push({ path: "/generatedAt", message: "is not a real date" });
  if (!isTimeZone(file.timezone))
    issues.push({ path: "/timezone", message: "is not a time zone this runtime knows" });
  if (file.privateRepos !== undefined && !settings.showCount) {
    issues.push({ path: "/privateRepos", message: "is present although settings.showCount is false" });
  }
  const unknownGroup = "names a group not in settings.groups";
  file.days.forEach((row, index) => {
    if (row.group !== null && !groups.has(row.group))
      issues.push({ path: pointer3("days", index, "group"), message: unknownGroup });
    issues.push(...languageIssues(row.languages, "days", index));
    issues.push(...commitIssues(row, "days", index));
    issues.push(...prFlowIssues(row, "days", index));
    issues.push(...lineIssues(row, "days", index));
  });
  const numbers = new Set(settings.anonymousRows.map((row) => row.number));
  file.repos.forEach((row, index) => {
    if (row.kind === "anonymous" && !numbers.has(anonymousLabelNumber(row.name) ?? 0)) {
      issues.push({ path: pointer3("repos", index, "name"), message: "has a number not in settings.anonymousRows" });
    }
  });
  file.repoDays.forEach((row, index) => {
    if (!repoKeys.has(row.repo))
      issues.push({ path: pointer3("repoDays", index, "repo"), message: "names a repo key not in repos" });
    issues.push(...languageIssues(row.languages ?? [], "repoDays", index));
    issues.push(...commitIssues(row, "repoDays", index));
    issues.push(...prFlowIssues(row, "repoDays", index));
    issues.push(...lineIssues(row, "repoDays", index));
  });
  return issues;
}
function sum2(values) {
  return values.reduce((total, n) => total + (n ?? 0), 0);
}
function minutesFitLengths(minutes, lengths) {
  let least = 0;
  let most = 0;
  for (const [bin, { from, to }] of SESSION_LENGTH_RANGES.entries()) {
    const n = lengths[bin] ?? 0;
    if (n === 0)
      continue;
    least += n * from;
    most += to === undefined ? Number.POSITIVE_INFINITY : n * to;
  }
  return minutes >= least && minutes <= most;
}
function commitIssues(row, table, index) {
  const issues = [];
  if (sum2(Object.values(row.commitHours)) !== row.commits) {
    issues.push({ path: pointer3(table, index, "commitHours"), message: "doesn't add up to the row's commits" });
  }
  if (sum2(Object.values(row.commitTypes)) !== row.commits) {
    issues.push({ path: pointer3(table, index, "commitTypes"), message: "doesn't add up to the row's commits" });
  }
  if (row.commitSizes !== undefined && sum2(row.commitSizes) > row.commits) {
    issues.push({ path: pointer3(table, index, "commitSizes"), message: "adds up to more than the row's commits" });
  }
  if (sum2(row.subjectLengths) > row.commits) {
    issues.push({ path: pointer3(table, index, "subjectLengths"), message: "adds up to more than the row's commits" });
  } else if (row.commits - sum2(row.subjectLengths) > (row.commitTypes.none ?? 0)) {
    issues.push({
      path: pointer3(table, index, "subjectLengths"),
      message: "leaves more commits without a subject length than commits typed none"
    });
  }
  if (sum2(row.sessionLengths) !== row.sessions) {
    issues.push({ path: pointer3(table, index, "sessionLengths"), message: "doesn't add up to the row's sessions" });
  } else if (!minutesFitLengths(row.sessionMinutes, row.sessionLengths)) {
    issues.push({ path: pointer3(table, index, "sessionMinutes"), message: "doesn't fit the row's session lengths" });
  }
  if (row.sessions > row.commits) {
    issues.push({ path: pointer3(table, index, "sessions"), message: "is more than the row's commits" });
  }
  if (row.sessions === 0 && row.sessionMinutes > 0) {
    issues.push({ path: pointer3(table, index, "sessionMinutes"), message: "is above zero with no sessions" });
  }
  return issues;
}
function prFlowIssues(row, table, index) {
  const issues = [];
  if (sum2(Object.values(row.prMergeHours ?? {})) !== row.prsMerged) {
    issues.push({ path: pointer3(table, index, "prMergeHours"), message: "doesn't add up to the row's merged PRs" });
  }
  if (sum2(Object.values(row.reviewOutcomes ?? {})) !== row.reviews) {
    issues.push({ path: pointer3(table, index, "reviewOutcomes"), message: "doesn't add up to the row's reviews" });
  }
  if (sum2(Object.values(row.reviewResponseHours ?? {})) > row.reviews) {
    issues.push({
      path: pointer3(table, index, "reviewResponseHours"),
      message: "adds up to more than the row's reviews"
    });
  }
  if (sum2(row.prSizes ?? []) > row.prsOpened) {
    issues.push({ path: pointer3(table, index, "prSizes"), message: "adds up to more than the row's PRs opened" });
  }
  return issues;
}
function languageIssues(languages, table, row) {
  const issues = repeatIssues(languages, (l) => l.name, (i) => pointer3(table, row, "languages", i), "repeats another language in this row");
  languages.forEach((l, i) => {
    if (!isPublishableLanguage(l.name)) {
      issues.push({ path: pointer3(table, row, "languages", i, "name"), message: "is not on GitHub Linguist's list" });
    }
  });
  return issues;
}
function lineIssues(row, table, index) {
  if ((row.testLines ?? 0) <= (row.linesAdded ?? 0) + (row.linesRemoved ?? 0))
    return [];
  return [{ path: pointer3(table, index, "testLines"), message: "is more than the row's lines" }];
}
// packages/source-github/src/api/body.ts
async function readCapped(response, maxBytes) {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) {
    await response.body?.cancel();
    return;
  }
  const reader = response.body?.getReader();
  if (reader === undefined)
    return "";
  const chunks = [];
  let size = 0;
  for (;; ) {
    const { done, value } = await reader.read();
    if (done)
      break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
// packages/source-github/src/api/client.ts
var API = "https://api.github.com";
var RETRIES = 3;
var RATE_LIMIT_WAITS = 5;
var MAX_WAIT_MS = 15 * 60 * 1000;
var REQUEST_TIMEOUT_MS = 60000;
var MAX_RESPONSE_BYTES = 32 * 1024 * 1024;

class ClientError extends Error {
  name = "ClientError";
  status;
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
var defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function createClient(options) {
  const get = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const maxBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  const headers = {
    authorization: `Bearer ${options.token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "tallied"
  };
  async function request(what, path, init) {
    let attempt = 0;
    let waits = 0;
    for (;; ) {
      let response;
      try {
        response = await get(`${API}${path}`, {
          ...init,
          headers: { ...headers, ...init.headers },
          redirect: "error",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
      } catch {
        if (attempt < RETRIES) {
          await sleep(backoff(attempt++));
          continue;
        }
        throw new ClientError(`${what} failed: no answer from GitHub after ${RETRIES + 1} tries`);
      }
      const wait = rateLimitWait(response, now());
      if (wait !== undefined) {
        await response.body?.cancel();
        if (wait > MAX_WAIT_MS)
          throw new ClientError(`${what} failed: rate limited for longer than the run waits`);
        if (waits < RATE_LIMIT_WAITS) {
          waits++;
          await sleep(wait);
          continue;
        }
        throw new ClientError(`${what} failed: still rate limited after waiting`);
      }
      if (response.status >= 500 && attempt < RETRIES) {
        await response.body?.cancel();
        await sleep(backoff(attempt++));
        continue;
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new ClientError(`${what} failed: GitHub answered ${response.status}`, response.status);
      }
      let text;
      try {
        const body = await readCapped(response, maxBytes);
        if (body === undefined)
          throw new ClientError(`${what} failed: GitHub's answer was too large`);
        text = body;
      } catch (error) {
        if (error instanceof ClientError)
          throw error;
        if (attempt < RETRIES) {
          await sleep(backoff(attempt++));
          continue;
        }
        throw new ClientError(`${what} failed: GitHub's answer was cut off ${RETRIES + 1} times`);
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new ClientError(`${what} failed: GitHub's answer wasn't JSON`);
      }
    }
  }
  return {
    async graphql(query, variables) {
      for (let attempt = 0;; attempt++) {
        const body = await request("a GraphQL query", "/graphql", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query, variables })
        });
        const errors = Array.isArray(body.errors) ? body.errors.map(errorShape) : [];
        if (errors.some((error) => error.type === "RATE_LIMITED") && attempt < RETRIES) {
          await sleep(Math.min(MAX_WAIT_MS, 60000 * (attempt + 1)));
          continue;
        }
        if (body.data === undefined || body.data === null) {
          throw new ClientError(`a GraphQL query failed: ${describeErrors(errors)}`);
        }
        return { data: body.data, errors };
      }
    },
    async rest(path) {
      if (!path.startsWith("/") || path.startsWith("//"))
        throw new ClientError("a REST path must start with one /");
      return await request("a REST read", path, { method: "GET" });
    }
  };
}
function errorShape(error) {
  const { type, path } = error ?? {};
  return {
    ...typeof type === "string" && /^[A-Z_]{1,40}$/.test(type) ? { type } : {},
    ...Array.isArray(path) ? { path: path.filter((p) => typeof p === "number" || typeof p === "string") } : {}
  };
}
function describeErrors(errors) {
  const types = [...new Set(errors.map((error) => error.type ?? "UNKNOWN"))];
  return types.length === 0 ? "no data and no error" : `GitHub returned ${types.join(", ")}`;
}
function backoff(attempt) {
  return 1000 * 2 ** attempt;
}
function rateLimitWait(response, nowMs) {
  if (response.status !== 403 && response.status !== 429)
    return;
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter !== null && /^\d{1,6}$/.test(retryAfter))
    return Number(retryAfter) * 1000;
  if (response.headers.get("x-ratelimit-remaining") === "0") {
    const reset = response.headers.get("x-ratelimit-reset");
    if (reset !== null && /^\d{1,12}$/.test(reset))
      return Math.max(1000, Number(reset) * 1000 - nowMs + 1000);
    return 60000;
  }
  return response.status === 429 ? 60000 : undefined;
}
// packages/source-github/src/api/errors.ts
class SourceError extends Error {
  name = "SourceError";
}
async function guarded(label, call) {
  try {
    return await call();
  } catch (error) {
    if (error instanceof ClientError)
      throw new SourceError(`source ${label}: ${error.message}`);
    throw error;
  }
}
async function query(label, call, allowed = []) {
  const answer = await guarded(label, call);
  const refused = answer.errors.filter((error) => !allowed.includes(error.type ?? ""));
  if (refused.length > 0)
    throw new SourceError(`source ${label}: a GraphQL query failed: ${describeErrors(refused)}`);
  return answer.data;
}

// packages/source-github/src/api/repos.ts
var MAX_REPO_PAGES = 100;
var MAX_RELEASE_PAGES = 100;
var REPO_FIELDS = `id databaseId nameWithOwner isPrivate isFork isArchived isEmpty stargazerCount forkCount createdAt pushedAt
  owner { id ... on User { databaseId } ... on Organization { databaseId } }`;
async function ownedRepos(client, label, ownerLogin) {
  const repos = [];
  let after = null;
  for (let page = 0;page < MAX_REPO_PAGES; page++) {
    const data = await query(label, () => client.graphql(`query OwnedRepos($login: String!, $after: String) {
          repositoryOwner(login: $login) {
            repositories(first: 100, after: $after, ownerAffiliations: [OWNER], orderBy: { field: CREATED_AT, direction: ASC }) {
              pageInfo { hasNextPage endCursor }
              nodes { ${REPO_FIELDS} }
            }
          }
        }`, { login: ownerLogin, after }), ["NOT_FOUND"]);
    const list = data.repositoryOwner?.repositories;
    if (list === undefined)
      throw new SourceError(`source ${label}: the owner wasn't found`);
    for (const node of list.nodes)
      if (node !== null)
        repos.push(repoFrom(node));
    if (!list.pageInfo.hasNextPage)
      return repos;
    after = list.pageInfo.endCursor;
  }
  throw new SourceError(`source ${label}: the owner has more repos than a read lists`);
}
async function reposById(client, label, ids) {
  const repos = [];
  for (let start = 0;start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100);
    const data = await query(label, () => client.graphql(`query ReposById($ids: [ID!]!) { nodes(ids: $ids) { __typename ... on Repository { ${REPO_FIELDS} } } }`, { ids: batch }), ["NOT_FOUND"]);
    for (const node of data.nodes)
      if (node?.__typename === "Repository")
        repos.push(repoFrom(node));
  }
  return repos;
}
async function repoByName(client, label, name) {
  const [owner, repo, extra] = name.split("/");
  if (owner === undefined || repo === undefined || extra !== undefined)
    return;
  const data = await query(label, () => client.graphql(`query RepoByName($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${REPO_FIELDS} } }`, { owner, name: repo }), ["NOT_FOUND"]);
  return data.repository === null ? undefined : repoFrom(data.repository);
}
async function releasesBy(client, label, repoIds, login) {
  const releases = [];
  const keep = (repo, nodes) => {
    for (const node of nodes) {
      if (node === null || node.isDraft || node.publishedAt === null)
        continue;
      if (node.author?.login.toLowerCase() !== login.toLowerCase())
        continue;
      releases.push({ repo, publishedAt: node.publishedAt, prerelease: node.isPrerelease });
    }
  };
  for (let start = 0;start < repoIds.length; start += 100) {
    const data = await query(label, () => client.graphql(`query Releases($ids: [ID!]!) { nodes(ids: $ids) { ... on Repository { id
          releases(first: 100, orderBy: { field: CREATED_AT, direction: ASC }) {
            pageInfo { hasNextPage endCursor } nodes { ${RELEASE_FIELDS} } } } } }`, { ids: repoIds.slice(start, start + 100) }), ["NOT_FOUND"]);
    for (const node of data.nodes) {
      if (node?.releases === undefined)
        continue;
      keep(node.id, node.releases.nodes);
      if (node.releases.pageInfo.hasNextPage && node.releases.pageInfo.endCursor !== null) {
        await moreReleases(client, label, node.id, node.releases.pageInfo.endCursor, keep);
      }
    }
  }
  return releases;
}
var RELEASE_FIELDS = "publishedAt isDraft isPrerelease author { login }";
async function moreReleases(client, label, repo, cursor, keep) {
  let after = cursor;
  for (let page = 0;page < MAX_RELEASE_PAGES; page++) {
    const data = await query(label, () => client.graphql(`query MoreReleases($id: ID!, $after: String) { node(id: $id) { ... on Repository {
          releases(first: 100, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) {
            pageInfo { hasNextPage endCursor } nodes { ${RELEASE_FIELDS} } } } } }`, { id: repo, after }), ["NOT_FOUND"]);
    const list = data.node?.releases;
    if (list === undefined)
      return;
    keep(repo, list.nodes);
    after = list.pageInfo.hasNextPage ? list.pageInfo.endCursor : null;
    if (after === null)
      return;
  }
  throw new SourceError(`source ${label}: a repo has more releases than a read lists`);
}
function repoFrom(node) {
  return {
    id: node.id,
    databaseId: node.databaseId,
    name: node.nameWithOwner,
    ownerId: node.owner.id,
    ownerDatabaseId: node.owner.databaseId,
    private: node.isPrivate !== false,
    fork: node.isFork,
    archived: node.isArchived,
    empty: node.isEmpty,
    stars: node.stargazerCount,
    forks: node.forkCount,
    createdAt: node.createdAt,
    pushedAt: node.pushedAt ?? undefined
  };
}

// packages/source-github/src/api/config-repos.ts
function ownerLogin2(name) {
  return (name.split("/")[0] ?? "").toLowerCase();
}
function shownOwnerLogins(namedOwners, talliedOwner) {
  return new Set([...namedOwners, talliedOwner].map((login) => login.toLowerCase()));
}
async function checkNamedRepos(client, label, refs, rules) {
  const named = shownOwnerLogins(rules.namedOwners, rules.talliedOwner);
  const sourceOwners = new Set(rules.sourceOwners);
  const repos = [];
  const problems = [];
  for (const ref of refs) {
    const repo = await repoByName(client, label, ref.name);
    if (repo === undefined) {
      problems.push(`${ref.place}: no public repo by that name; give a private repo by its node ID`);
    } else if (repo.private) {
      problems.push(`${ref.place}: that repo is private; give it by its node ID so its name stays out of the config`);
    } else if (sourceOwners.has(repo.ownerDatabaseId) && !named.has(ownerLogin2(repo.name))) {
      problems.push(`${ref.place}: its owner is a source owner that isn't in named.owners`);
    } else {
      repos.push({ place: ref.place, id: repo.id });
    }
  }
  return { repos, problems };
}
// packages/source-github/src/api/daily.ts
function apiDays(lists, timezone) {
  const dayOf = dayFormatter(timezone);
  const days = new Map;
  const dayAt = (repo, at) => {
    if (at === undefined)
      return;
    const date = dayOf(at);
    if (date === undefined)
      return;
    const key = `${date} ${repo}`;
    const day = days.get(key) ?? { date, repo, prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 };
    days.set(key, day);
    return day;
  };
  const add = (repo, at, flow, count) => {
    const day = dayAt(repo, at);
    if (day === undefined)
      return;
    if (count !== undefined)
      day[count] += 1;
    addPrFlowInto(day, flow);
  };
  const bin = (key) => key === undefined ? {} : { [key]: 1 };
  for (const pr of lists.pullRequests) {
    add(pr.repo, pr.createdAt, prSizes(pr.additions + pr.deletions), "prsOpened");
    if (pr.mergedAt !== undefined) {
      const mergeBin = hourBin(pr.createdAt, pr.mergedAt);
      if (mergeBin !== undefined)
        add(pr.repo, pr.mergedAt, { prMergeHours: { [mergeBin]: 1 } }, "prsMerged");
    } else if (pr.state === "CLOSED") {
      add(pr.repo, pr.closedAt, { prsClosed: 1 });
    }
    if (pr.firstReviewAt !== undefined) {
      add(pr.repo, pr.firstReviewAt, { prFirstReviewHours: bin(hourBin(pr.readyAt, pr.firstReviewAt)) });
    }
  }
  const firstReview = new Map;
  for (const review of lists.reviews) {
    const at = Date.parse(review.submittedAt);
    if (Number.isNaN(at))
      continue;
    const seen = firstReview.get(review.pullRequest);
    if (seen === undefined || at < seen)
      firstReview.set(review.pullRequest, at);
  }
  for (const review of lists.reviews) {
    const timed = firstReview.get(review.pullRequest) === Date.parse(review.submittedAt);
    if (timed)
      firstReview.delete(review.pullRequest);
    add(review.repo, review.submittedAt, {
      reviewOutcomes: { [reviewOutcome(review.state)]: 1 },
      reviewComments: review.comments,
      ...timed ? { reviewResponseHours: bin(hourBin(review.pullRequestReadyAt, review.submittedAt)) } : {}
    }, "reviews");
  }
  for (const issue of lists.issues)
    add(issue.repo, issue.createdAt, {}, "issuesOpened");
  for (const release of lists.releases ?? []) {
    const day = dayAt(release.repo, release.publishedAt);
    if (day !== undefined)
      day.releases = (day.releases ?? 0) + 1;
  }
  return [...days.values()].sort((a, b) => a.date === b.date ? a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0 : a.date < b.date ? -1 : 1);
}
// packages/source-github/src/api/activity.ts
var SEARCH_LIMIT = 1000;
var SMALLEST_WINDOW_MS = 60 * 60 * 1000;
var FIRST_REVIEWS = 20;
var REVIEWS_PER_PR = 100;
var REPO_REF = "repository { id isPrivate owner { ... on User { databaseId } ... on Organization { databaseId } } }";
var READY_FOR_REVIEW = "timelineItems(last: 1, itemTypes: [READY_FOR_REVIEW_EVENT]) { nodes { ... on ReadyForReviewEvent { createdAt } } }";
function readyAtOf(node) {
  return node.timelineItems.nodes.find((item) => item !== null)?.createdAt ?? node.createdAt;
}
async function pullRequests(client, label, options) {
  const login = options.login.toLowerCase();
  const nodes = await search(client, label, "is:pr", `author:${options.login}`, options, `
    ... on PullRequest { id createdAt mergedAt closedAt state isDraft additions deletions changedFiles ${REPO_REF}
      reviews(first: ${FIRST_REVIEWS}) { totalCount nodes { submittedAt author { login } } }
      comments { totalCount }
      ${READY_FOR_REVIEW} }`);
  return nodes.map((node) => ({
    ...refOf(node),
    id: node.id,
    createdAt: node.createdAt,
    mergedAt: node.mergedAt ?? undefined,
    closedAt: node.closedAt ?? undefined,
    state: node.state,
    draft: node.isDraft,
    additions: node.additions,
    deletions: node.deletions,
    changedFiles: node.changedFiles,
    readyAt: readyAtOf(node),
    firstReviewAt: node.reviews.nodes.find((review) => review?.submittedAt && review.author?.login.toLowerCase() !== login)?.submittedAt ?? undefined,
    reviews: node.reviews.totalCount,
    comments: node.comments.totalCount
  }));
}
async function reviews(client, label, options) {
  const login = options.login;
  checkLogins(label, options);
  const nodes = await search(client, label, "is:pr", `reviewed-by:${login} -author:${login}`, options, `
    ... on PullRequest { id createdAt author { login } ${REPO_REF}
      reviews(first: ${REVIEWS_PER_PR}, author: "${login}") { nodes { submittedAt state comments { totalCount } } }
      ${READY_FOR_REVIEW} }`);
  const result = [];
  for (const node of nodes) {
    if (node.author?.login.toLowerCase() === login.toLowerCase())
      continue;
    const readyAt = readyAtOf(node);
    for (const review of node.reviews.nodes) {
      if (review === null || review.submittedAt === null || !isReviewState(review.state))
        continue;
      result.push({
        ...refOf(node),
        pullRequest: node.id,
        submittedAt: review.submittedAt,
        state: review.state,
        comments: review.comments.totalCount,
        pullRequestReadyAt: readyAt
      });
    }
  }
  return result;
}
async function issues(client, label, options) {
  const nodes = await search(client, label, "is:issue", `author:${options.login}`, options, `
    ... on Issue { id createdAt closedAt ${REPO_REF} }`);
  return nodes.map((node) => ({
    ...refOf(node),
    id: node.id,
    createdAt: node.createdAt,
    closedAt: node.closedAt ?? undefined
  }));
}
function isReviewState(state) {
  return state === "APPROVED" || state === "CHANGES_REQUESTED" || state === "COMMENTED" || state === "DISMISSED";
}
function refOf(node) {
  return {
    repo: node.repository.id,
    repoPrivate: node.repository.isPrivate !== false,
    ownerDatabaseId: node.repository.owner.databaseId
  };
}
function searchQuery(label, kind, who, options, from, to) {
  checkLogins(label, options);
  const where = "owner" in options.scope ? `${qualifier(options.scope.owner.kind)}:${options.scope.owner.login}` : options.scope.exceptOwners.map((owner) => `-${qualifier(owner.kind)}:${owner.login}`).join(" ");
  return `${kind} ${who} ${where} created:${stamp(from)}..${stamp(to)}`.replace(/ +/g, " ").trim();
}
function checkLogins(label, options) {
  const owners = "owner" in options.scope ? [options.scope.owner] : options.scope.exceptOwners;
  for (const login of [options.login, ...owners.map((owner) => owner.login)]) {
    if (!GITHUB_LOGIN.test(login))
      throw new SourceError(`source ${label}: a login in a search isn't a GitHub login`);
  }
}
function qualifier(kind) {
  return kind === "User" ? "user" : "org";
}
function stamp(date) {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}
async function search(client, label, kind, who, options, fields) {
  const results = [];
  const seen = new Set;
  const windows = [[options.from, options.to]];
  while (windows.length > 0) {
    const [from, to] = windows.shift();
    const text = searchQuery(label, kind, who, options, from, to);
    let after = null;
    for (let page = 0;; page++) {
      const data = await query(label, () => client.graphql(`query Search($query: String!, $after: String) { search(type: ISSUE, query: $query, first: 100, after: $after) {
            issueCount pageInfo { hasNextPage endCursor } nodes { ${fields} } } }`, { query: text, after }));
      if (page === 0 && data.search.issueCount > SEARCH_LIMIT) {
        const span = to.getTime() - from.getTime();
        if (span <= SMALLEST_WINDOW_MS) {
          throw new SourceError(`source ${label}: more than ${SEARCH_LIMIT} results in one hour; GitHub can't list them all`);
        }
        const middle = new Date(from.getTime() + Math.floor(span / 2 / 1000) * 1000);
        windows.unshift([from, middle], [new Date(middle.getTime() + 1000), to]);
        break;
      }
      for (const node of data.search.nodes) {
        if (node === null)
          continue;
        const id = node.id;
        if (id !== undefined) {
          if (seen.has(id))
            continue;
          seen.add(id);
        }
        results.push(node);
      }
      if (!data.search.pageInfo.hasNextPage)
        break;
      after = data.search.pageInfo.endCursor;
      if (page >= SEARCH_LIMIT / 100)
        throw new SourceError(`source ${label}: a search kept giving more pages`);
    }
  }
  return results;
}

// packages/source-github/src/api/source.ts
var MAX_REPO_PAGES2 = 100;
async function identifySource(client, label, ownerLogin) {
  const viewer = await readViewer(client, label);
  const privateOwners = new Set;
  for (let page = 1;page <= MAX_REPO_PAGES2; page++) {
    const repos = await guarded(label, () => client.rest(`/user/repos?per_page=100&page=${page}`));
    if (!Array.isArray(repos))
      throw new SourceError(`source ${label}: GitHub's repo list wasn't a list`);
    for (const repo of repos) {
      if (repo.private === false)
        continue;
      const ownerId = repo.owner?.id;
      if (typeof ownerId !== "number")
        throw new SourceError(`source ${label}: GitHub's repo list was malformed`);
      privateOwners.add(ownerId);
    }
    if (repos.length < 100)
      break;
    if (page === MAX_REPO_PAGES2)
      throw new SourceError(`source ${label}: the token sees more repos than a read lists`);
  }
  if (privateOwners.size > 1) {
    throw new SourceError(`source ${label}: the token sees private repos of more than one owner; use one token per owner`);
  }
  const given = ownerLogin?.trim();
  const givenOwner = given === undefined || given === "" ? undefined : await readOwner(client, label, given);
  const [detected] = [...privateOwners];
  if (detected === undefined) {
    if (givenOwner === undefined) {
      throw new SourceError(`source ${label}: the token sees no private repo, so its owner must be given in _OWNER`);
    }
    return { viewer, owner: givenOwner };
  }
  if (givenOwner !== undefined && givenOwner.databaseId !== detected) {
    throw new SourceError(`source ${label}: the owner given in _OWNER isn't the owner the token reads`);
  }
  return { viewer, owner: givenOwner ?? await readOwnerById(client, label, detected) };
}
var VIEWER_QUERY = "query Viewer { viewer { login id databaseId createdAt } }";
async function readViewer(client, label) {
  const data = await query(label, () => client.graphql(VIEWER_QUERY, {}));
  return data.viewer;
}
var OWNER_FIELDS = "__typename login id ... on User { databaseId } ... on Organization { databaseId }";
async function readOwner(client, label, login) {
  if (!GITHUB_LOGIN.test(login)) {
    throw new SourceError(`source ${label}: the owner given in _OWNER isn't a GitHub login`);
  }
  const data = await query(label, () => client.graphql(`query Owner($login: String!) { repositoryOwner(login: $login) { ${OWNER_FIELDS} } }`, { login }), ["NOT_FOUND"]);
  return ownerFrom(data.repositoryOwner, label);
}
async function readOwnerById(client, label, databaseId) {
  const account = await guarded(label, () => client.rest(`/user/${databaseId}`));
  if (typeof account.login !== "string")
    throw new SourceError(`source ${label}: GitHub didn't name the token's owner`);
  const owner = await readOwner(client, label, account.login);
  if (owner.databaseId !== databaseId)
    throw new SourceError(`source ${label}: GitHub named a different owner`);
  return owner;
}
function ownerFrom(node, label) {
  if (node === null || node.__typename !== "User" && node.__typename !== "Organization") {
    throw new SourceError(`source ${label}: the owner wasn't found`);
  }
  return { login: node.login, id: node.id, databaseId: node.databaseId, kind: node.__typename };
}

// packages/source-github/src/api/read-source.ts
var FOLLOWERS_QUERY = "query Followers { viewer { followers { totalCount } } }";
async function readSource(input) {
  const { client, label } = input;
  const identity = await identifySource(client, label, input.ownerLogin);
  const repos = await ownedRepos(client, label, identity.owner.login);
  const scope = { owner: { login: identity.owner.login, kind: identity.owner.kind } };
  const options = readOptions(identity, scope, input.now);
  const releases = await releasesBy(client, label, repos.map((repo) => repo.id), identity.viewer.login);
  const data = await query(label, () => client.graphql(FOLLOWERS_QUERY, {}));
  return {
    label,
    identity,
    repos,
    releases,
    followers: data.viewer.followers.totalCount,
    ...await activityIn(client, label, options)
  };
}
async function readElsewhere(client, label, identity, owners, now) {
  const scope = { exceptOwners: owners.map((owner) => ({ login: owner.login, kind: owner.kind })) };
  const lists = await activityIn(client, label, readOptions(identity, scope, now));
  const ids = [...new Set([...lists.pullRequests, ...lists.reviews, ...lists.issues].map((item) => item.repo))];
  return { ...lists, repos: await reposById(client, label, ids) };
}
function readOptions(identity, scope, now) {
  return { login: identity.viewer.login, scope, from: new Date(identity.viewer.createdAt), to: now };
}
async function activityIn(client, label, options) {
  return {
    pullRequests: await pullRequests(client, label, options),
    reviews: await reviews(client, label, options),
    issues: await issues(client, label, options)
  };
}
// packages/source-github/src/git/exclude.ts
function wildcard(pattern, text, isStar, matchOne) {
  let p = 0;
  let t = 0;
  let starP = -1;
  let starT = 0;
  while (t < text.length) {
    const current = pattern[p];
    if (current !== undefined && isStar(current)) {
      starP = p++;
      starT = t;
    } else if (current !== undefined && matchOne(current, text[t])) {
      p++;
      t++;
    } else if (starP !== -1) {
      p = starP + 1;
      t = ++starT;
    } else {
      return false;
    }
  }
  while (p < pattern.length && isStar(pattern[p]))
    p++;
  return p === pattern.length;
}
function segmentMatches(glob, segment) {
  return wildcard([...glob], [...segment], (c) => c === "*", (c, s) => c === "?" || c === s);
}
function pathMatches(glob, path) {
  return wildcard(glob, path, (g) => g === "**", segmentMatches);
}
function compileExclude(globs) {
  const byPath = globs.filter((glob) => glob.includes("/")).map((glob) => glob.replace(/^\/+/, "").replace(/\/$/, "/**").split("/")).map((segments) => segments.at(-1) === "**" ? [...segments, "*"] : segments);
  const byName = globs.filter((glob) => !glob.includes("/"));
  return (path) => {
    const segments = path.split("/");
    const name = segments.at(-1) ?? "";
    return byPath.some((glob) => pathMatches(glob, segments)) || byName.some((glob) => segmentMatches(glob, name));
  };
}

// packages/source-github/src/git/count.ts
var BOT_EMAIL = /\[bot\]@users\.noreply\.github\.com$/i;
function isBot(name, email) {
  return BOT_EMAIL.test(email) || /\[bot\]$/i.test(name.trim());
}
function trailerPerson(value) {
  const match = /^(.*?)<([^<>]*)>\s*$/.exec(value);
  return match === null ? { name: "", email: value.trim() } : { name: match[1] ?? "", email: (match[2] ?? "").trim() };
}
function isOwnNoreply(email, login) {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at === -1 || lower.slice(at) !== "@users.noreply.github.com")
    return false;
  const local = lower.slice(0, at);
  const user = login.toLowerCase();
  return local === user || local.replace(/^\d+\+/, "") === user;
}
function mineTest(identity) {
  const emails = new Set(identity.emails.map((email) => email.trim().toLowerCase()));
  const login = identity.login.toLowerCase();
  return (email) => {
    const lower = email.trim().toLowerCase();
    if (lower === "" || BOT_EMAIL.test(lower))
      return false;
    return emails.has(lower) || isOwnNoreply(lower, login);
  };
}
function peopleOn(commit) {
  const people = new Set;
  for (const { name, email } of [
    { name: commit.authorName, email: commit.authorEmail },
    ...commit.coAuthors.map(trailerPerson)
  ]) {
    const lower = email.trim().toLowerCase();
    if (lower !== "" && !isBot(name, lower))
      people.add(lower);
  }
  return people;
}
function usersCommit(identity) {
  const isMine = mineTest(identity);
  return (commit) => !isBot(commit.authorName, commit.authorEmail) && [...peopleOn(commit)].some(isMine);
}
function countCommits(commits, identity, options) {
  const isMine = mineTest(identity);
  const excluded = compileExclude(options.exclude);
  const dayOf = dayFormatter(options.timezone);
  const hourOf = hourFormatter(options.timezone);
  const days = new Map;
  for (const commit of commits) {
    if (isBot(commit.authorName, commit.authorEmail))
      continue;
    const people = peopleOn(commit);
    const mine = [...people].filter(isMine);
    if (mine.length === 0)
      continue;
    const date = dayOf(commit.authorDate);
    if (date === undefined)
      continue;
    const hour = hourOf(commit.authorDate);
    if (hour === undefined)
      throw new Error("couldn't read a commit's hour in the configured time zone");
    const day = days.get(date) ?? {
      commits: 0,
      languages: new Map,
      importedAdded: 0,
      importedRemoved: 0,
      testLines: 0,
      commitTimes: [],
      ...emptyCommitStyle()
    };
    days.set(date, day);
    day.commits += 1;
    day.commitTimes.push(new Date(commit.authorDate).getTime());
    day.commitHours[String(hour)] = (day.commitHours[String(hour)] ?? 0) + 1;
    const type = commit.parents.length > 1 ? "none" : commitTypeOf(commit.subject);
    day.commitTypes[type] = (day.commitTypes[type] ?? 0) + 1;
    if (commit.parents.length > 1)
      continue;
    const subjectBin = subjectLengthBin(commit.subject);
    day.subjectLengths[subjectBin] = (day.subjectLengths[subjectBin] ?? 0) + 1;
    const counted = commit.files.filter((file) => file.added !== undefined && file.removed !== undefined && file.path.length <= MAX_CHECKED_PATH && skippedPath(file.path) === undefined && !excluded(file.path));
    const total = counted.reduce((sum, file) => sum + file.added + file.removed, 0);
    const bin = sizeBin(total);
    if (bin !== undefined)
      day.commitSizes[bin] = (day.commitSizes[bin] ?? 0) + 1;
    const others = people.size - mine.length;
    const share = others === 0 ? 1 : { none: 0, split: 1 / (others + 1), full: 1 }[options.coAuthoredLines];
    if (share === 0)
      continue;
    if (total > IMPORT_THRESHOLD) {
      for (const file of counted) {
        day.importedAdded += file.added * share;
        day.importedRemoved += file.removed * share;
      }
      continue;
    }
    for (const file of counted) {
      const name = languageOfPath(file.path);
      const language = day.languages.get(name) ?? { added: 0, removed: 0 };
      language.added += file.added * share;
      language.removed += file.removed * share;
      day.languages.set(name, language);
      if (isTestPath(file.path))
        day.testLines += (file.added + file.removed) * share;
    }
  }
  return [...days.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([date, day]) => {
    const languages = [...day.languages.entries()].map(([name, lines]) => ({ name, added: Math.round(lines.added), removed: Math.round(lines.removed) })).filter((language) => language.added > 0 || language.removed > 0).sort(byLinesChanged);
    const linesAdded = languages.reduce((sum, l) => sum + l.added, 0);
    const linesRemoved = languages.reduce((sum, l) => sum + l.removed, 0);
    return {
      date,
      commits: day.commits,
      linesAdded,
      linesRemoved,
      languages,
      importedAdded: Math.round(day.importedAdded),
      importedRemoved: Math.round(day.importedRemoved),
      testLines: Math.min(Math.round(day.testLines), linesAdded + linesRemoved),
      commitHours: day.commitHours,
      commitTypes: day.commitTypes,
      commitSizes: day.commitSizes,
      subjectLengths: day.subjectLengths,
      commitTimes: day.commitTimes
    };
  });
}

// packages/source-github/src/git/read-repo.ts
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// packages/source-github/src/git/log.ts
import { randomBytes } from "node:crypto";
function newNonce() {
  return randomBytes(16).toString("hex");
}
function separators(nonce) {
  return { record: `\x1E${nonce}`, field: `\x1F${nonce}`, trailer: `\x1D${nonce}` };
}
function logArgs(nonce, scope = {}) {
  if (!/^[0-9a-f]{32}$/.test(nonce))
    throw new Error("the separator nonce must be 32 hex digits");
  const commits = scope.commits;
  if (commits !== undefined && (commits.length === 0 || !commits.every((sha) => /^[0-9a-f]{40}$/.test(sha)))) {
    throw new Error("commits to read must be full SHAs, at least one");
  }
  const record = `%x1e${nonce}`;
  const field = `%x1f${nonce}`;
  const trailers = `%(trailers:key=Co-authored-by,valueonly,separator=%x1d${nonce})`;
  return [
    "-c",
    "core.quotePath=false",
    "log",
    "-z",
    ...scope.files === false ? [] : ["-M", "--numstat"],
    `--format=${record}%H${field}%P${field}%ae${field}%an${field}%aI${field}%s${field}${trailers}${field}`,
    ...commits === undefined ? ["HEAD"] : ["--no-walk=unsorted", ...commits]
  ];
}
var ISO_DATE2 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/;
function parseLog(output, nonce) {
  const { record: RECORD, field: FIELD, trailer: TRAILER } = separators(nonce);
  const commits = [];
  for (const record of output.split(RECORD)) {
    if (record === "")
      continue;
    const headerEnd = record.indexOf(`${FIELD}\x00`);
    if (headerEnd === -1)
      throw new Error("git log output has a commit without its header's end");
    const [sha, parents, authorEmail, authorName, authorDate, subject, trailers] = record.slice(0, headerEnd).split(FIELD);
    if (sha === undefined || !/^[0-9a-f]{40}$/.test(sha) || authorDate === undefined) {
      throw new Error("git log output has a commit header that doesn't parse");
    }
    if (!ISO_DATE2.test(authorDate))
      continue;
    commits.push({
      sha,
      parents: parents === "" || parents === undefined ? [] : parents.split(" "),
      authorEmail: authorEmail ?? "",
      authorName: authorName ?? "",
      authorDate,
      subject: subject ?? "",
      coAuthors: (trailers ?? "").split(TRAILER).filter((value) => value.trim() !== ""),
      files: parseFiles(record.slice(headerEnd + FIELD.length + 1))
    });
  }
  return commits;
}
function parseFiles(body) {
  const tokens = body.replace(/^\n/, "").split("\x00");
  const files = [];
  for (let index = 0;index < tokens.length; index++) {
    const token = tokens[index] ?? "";
    if (token === "")
      continue;
    const first = token.indexOf("\t");
    const second = first === -1 ? -1 : token.indexOf("\t", first + 1);
    if (second === -1)
      throw new Error("git log output has a file line that doesn't parse");
    const added = token.slice(0, first);
    const removed = token.slice(first + 1, second);
    const path = token.slice(second + 1);
    let finalPath = path;
    if (path === "") {
      index += 2;
      finalPath = tokens[index] ?? "";
      if (finalPath === "")
        throw new Error("git log output has a rename without its new path");
    }
    files.push({ path: finalPath, added: lineCount(added), removed: lineCount(removed) });
  }
  return files;
}
function lineCount(text) {
  if (text === "-")
    return;
  if (!/^\d+$/.test(text))
    throw new Error("git log output has a line count that isn't a number");
  return Number(text);
}

// packages/source-github/src/git/runner.ts
import { spawn } from "node:child_process";
var CREDENTIAL_HELPER = '!f() { echo username=x-access-token; echo "password=$TALLIED_GIT_TOKEN"; }; f';
var MAX_GIT_OUTPUT_BYTES = 256 * 1024 * 1024;
var GIT_TIMEOUT_MS = 10 * 60 * 1000;

class GitError extends Error {
  name = "GitError";
}
function gitOptions(withToken, local) {
  return [
    "-c",
    "protocol.allow=never",
    "-c",
    "protocol.https.allow=always",
    ...local && !withToken ? ["-c", "protocol.file.allow=always"] : [],
    ...withToken ? ["-c", "credential.helper=", "-c", `credential.https://github.com.helper=${CREDENTIAL_HELPER}`] : [],
    "-c",
    "core.hooksPath=/dev/null"
  ];
}
function gitRunner(options) {
  const withToken = options.token !== undefined;
  const env = {
    PATH: process.env.PATH,
    HOME: options.home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    ...withToken ? { TALLIED_GIT_TOKEN: options.token } : {}
  };
  const prefix = gitOptions(withToken, options.allowLocal === true);
  const limits = {
    timeoutMs: options.timeoutMs ?? GIT_TIMEOUT_MS,
    maxBytes: options.maxOutputBytes ?? MAX_GIT_OUTPUT_BYTES
  };
  return (cwd, args) => runGit([...prefix, ...args], cwd, env, limits);
}
function runGit(args, cwd, env, limits) {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "ignore"] });
    const chunks = [];
    let size = 0;
    let failure;
    const killGroup = (reason) => {
      failure ??= reason;
      try {
        if (child.pid !== undefined)
          process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    };
    const timer = setTimeout(() => killGroup("git didn't finish in time"), limits.timeoutMs);
    child.stdout.on("data", (chunk) => {
      size += chunk.byteLength;
      if (size > limits.maxBytes)
        killGroup("its output was too large");
      else
        chunks.push(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      const code = typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? error.code : "unknown";
      reject(new GitError(`couldn't run git (${code})`));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (failure !== undefined)
        reject(new GitError(failure));
      else if (code === 0)
        resolve(Buffer.concat(chunks).toString("utf8"));
      else if (code !== null)
        reject(new GitError(`git exited ${code}`));
      else
        reject(new GitError(`git was stopped (${signal ?? "unknown"})`));
    });
  });
}

// packages/source-github/src/git/read-repo.ts
var GITHUB_REMOTE = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+(?:\.git)?$/;
function isGithubRemote(remote) {
  return GITHUB_REMOTE.test(remote);
}
function cloneArgs(remote) {
  return ["clone", "--quiet", "--filter=blob:none", "--no-checkout", "--", remote, "repo"];
}

class ReadRepoError extends Error {
}
var COMMITS_PER_CALL = 1000;
async function readRepo(input) {
  const local = input.allowLocal === true && input.token === undefined;
  if (!local && !isGithubRemote(input.remote)) {
    throw new ReadRepoError("a repo read must be an https://github.com/<owner>/<repo> address");
  }
  const work = await mkdtemp(join(input.workRoot ?? tmpdir(), "tallied-read-"));
  try {
    const runGit = gitRunner({ home: work, token: input.token, allowLocal: local });
    const git = async (step, cwd, args) => {
      try {
        return await runGit(cwd, args);
      } catch (error) {
        if (error instanceof GitError)
          throw new ReadRepoError(`couldn't read a repo's history (${step}: ${error.message})`);
        throw error;
      }
    };
    await git("clone", work, cloneArgs(input.remote));
    const repo = join(work, "repo");
    const nonce = newNonce();
    const log = async (scope) => {
      const output = await git("log", repo, logArgs(nonce, scope));
      try {
        return parseLog(output, nonce);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "its output didn't parse";
        throw new ReadRepoError(`couldn't read a repo's history (log: ${reason})`);
      }
    };
    if (input.select === undefined)
      return await log();
    const selected = (await log({ files: false })).filter(input.select);
    const wanted = selected.filter((commit) => commit.parents.length <= 1).map((commit) => commit.sha);
    const files = new Map;
    const perCall = input.commitsPerCall ?? COMMITS_PER_CALL;
    for (let start = 0;start < wanted.length; start += perCall) {
      for (const commit of await log({ commits: wanted.slice(start, start + perCall) })) {
        files.set(commit.sha, commit.files);
      }
    }
    return selected.map((commit) => ({ ...commit, files: files.get(commit.sha) ?? [] }));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

// packages/source-github/src/collect.ts
async function collect(input) {
  const { config } = input;
  const sources = matchSources(input);
  const first = sources[0];
  const reads = [];
  for (const source of sources) {
    const read = await readSource({
      client: source.client,
      label: source.token.label,
      ownerLogin: source.token.ownerLogin,
      now: input.now
    });
    reads.push({ source, read });
  }
  const firstRead = checkIdentities(reads.map(({ read }) => read));
  if (firstRead.identity.viewer.login.toLowerCase() !== input.talliedOwner.toLowerCase()) {
    throw new SourceError(`source ${firstRead.label}: its token acts for another account than the Tallied repo's owner`);
  }
  const owners = reads.map(({ read }) => read.identity.owner);
  const identity = { emails: input.emails, login: firstRead.identity.viewer.login };
  const shownOwners = shownOwnerLogins(config.named.owners, input.talliedOwner);
  const entries = new Map;
  const lists = reads.map(({ read }) => read);
  for (const { source, read } of reads) {
    const groups = config.groups.filter((group) => group.sources.includes(read.label)).map((group) => group.label);
    for (const repo of read.repos) {
      if (!repo.fork)
        entries.set(repo.id, { repo, source, groups: new Set(groups), clone: !repo.empty });
    }
  }
  const elsewhereGroups = config.groups.filter((group) => group.countReposYouDontOwn && group.sources.length > 0).map((group) => group.label);
  const listsRepos = config.groups.some((group) => group.repos.length > 0);
  if (elsewhereGroups.length > 0 || listsRepos) {
    const elsewhere = await readElsewhere(first.client, first.token.label, firstRead.identity, owners, input.now);
    lists.push(elsewhere);
    const merged = new Set(elsewhere.pullRequests.filter((pr) => pr.state === "MERGED").map((pr) => pr.repo));
    for (const repo of elsewhere.repos) {
      if (repo.fork || entries.has(repo.id))
        continue;
      const clone = merged.has(repo.id) && !repo.empty;
      entries.set(repo.id, { repo, source: first, groups: new Set(elsewhereGroups), clone });
    }
  }
  const problems = await addGroupRepos(input, sources, entries, owners);
  problems.push(...await scopedNameProblems(input, sources, owners));
  const unnamedOwnerIds = new Set(owners.filter((owner) => !shownOwners.has(owner.login.toLowerCase())).map((owner) => owner.databaseId));
  problems.push(...listedPublicIdProblems(config, entries, unnamedOwnerIds));
  if (problems.length > 0) {
    return { repos: [], days: [], terms: leakTerms(input, owners, shownOwners, firstRead.identity.viewer), problems };
  }
  const counted = [...entries.values()].filter((entry) => entry.groups.size > 0);
  const timezone = config.timezone ?? DEFAULTS.timezone;
  const days = new Map;
  const row = (date, repo) => {
    const key = `${date} ${repo}`;
    let existing = days.get(key);
    if (existing === undefined) {
      existing = { date, repo, ...emptyActivity(), ...emptyCommitStyle(), languages: [], commitTimes: [] };
      days.set(key, existing);
    }
    return existing;
  };
  const ids = new Set(counted.map((entry) => entry.repo.id));
  const inCounted = (items) => items.filter((item) => ids.has(item.repo));
  const apiLists = {
    pullRequests: inCounted(lists.flatMap((list) => list.pullRequests)),
    reviews: inCounted(lists.flatMap((list) => list.reviews)),
    issues: inCounted(lists.flatMap((list) => list.issues))
  };
  const releases = inCounted(reads.flatMap(({ read }) => read.releases));
  for (const day of apiDays({ ...apiLists, releases }, timezone)) {
    const target = row(day.date, day.repo);
    target.prsOpened += day.prsOpened;
    target.prsMerged += day.prsMerged;
    target.reviews += day.reviews;
    target.issuesOpened += day.issuesOpened;
    addPrFlowInto(target, day);
    if ((day.releases ?? 0) > 0)
      target.releases = (target.releases ?? 0) + (day.releases ?? 0);
  }
  const readHistory = input.readHistory ?? readRepo;
  const options = { timezone, coAuthoredLines: config.coAuthoredLines, exclude: config.exclude };
  for (const entry of counted) {
    if (!entry.clone)
      continue;
    let commits;
    try {
      commits = await readHistory({
        remote: `https://github.com/${entry.repo.name}.git`,
        token: entry.source.token.token,
        select: usersCommit(identity)
      });
    } catch (error) {
      if (error instanceof ReadRepoError)
        throw new SourceError(`source ${entry.source.token.label}: ${error.message}`);
      throw error;
    }
    for (const day of countCommits(commits, identity, options)) {
      const target = row(day.date, entry.repo.id);
      target.commits += day.commits;
      target.linesAdded += day.linesAdded;
      target.linesRemoved += day.linesRemoved;
      target.importedAdded += day.importedAdded;
      target.importedRemoved += day.importedRemoved;
      target.languages = day.languages;
      addCommitStyle(target, day);
      target.commitTimes = [...target.commitTimes, ...day.commitTimes];
      if (day.testLines > 0)
        target.testLines = (target.testLines ?? 0) + day.testLines;
    }
  }
  return {
    repos: counted.map(({ repo, groups }) => ({
      id: repo.id,
      databaseId: repo.databaseId,
      name: repo.name,
      ownerId: repo.ownerId,
      private: repo.private || unnamedOwnerIds.has(repo.ownerDatabaseId),
      groups: config.groups.map((group) => group.label).filter((label) => groups.has(label)),
      stars: repo.stars,
      forks: repo.forks,
      createdAt: repo.createdAt
    })),
    followers: firstRead.followers,
    days: [...days.values()].sort((a, b) => compareText2(`${a.date} ${a.repo}`, `${b.date} ${b.repo}`)),
    terms: leakTerms(input, owners, shownOwners, firstRead.identity.viewer),
    problems
  };
}
function compareText2(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function matchSources(input) {
  const labels = input.config.sources.map((source) => source.label);
  if (labels.length === 0)
    throw new SourceError("no source to read");
  const byLabel = new Map;
  for (const token of input.sources) {
    if (byLabel.has(token.label))
      throw new SourceError(`source ${token.label}: given twice`);
    if (!labels.includes(token.label))
      throw new SourceError(`source ${token.label}: not in the config`);
    byLabel.set(token.label, token);
  }
  const clientFor = input.clientFor ?? ((token) => createClient({ token }));
  return labels.map((label) => {
    const token = byLabel.get(label);
    if (token === undefined)
      throw new SourceError(`source ${label}: no token given`);
    return { token, client: clientFor(token.token) };
  });
}
function checkIdentities(reads) {
  const [first, ...rest] = reads;
  if (first === undefined)
    throw new SourceError("no source to read");
  for (const read of rest) {
    if (read.identity.viewer.databaseId !== first.identity.viewer.databaseId) {
      throw new SourceError(`source ${read.label}: its token acts for another account than source ${first.label}'s`);
    }
  }
  const seen = new Map;
  for (const read of reads) {
    const other = seen.get(read.identity.owner.databaseId);
    if (other !== undefined)
      throw new SourceError(`sources ${other} and ${read.label} read the same owner`);
    seen.set(read.identity.owner.databaseId, read.label);
  }
  return first;
}
async function addGroupRepos(input, sources, entries, owners) {
  const first = sources[0];
  const groupAt = new Map;
  const named = [];
  const byId = [];
  input.config.groups.forEach((group, g) => {
    group.repos.forEach((ref, r) => {
      const place = `groups[${g}].repos[${r}]`;
      groupAt.set(place, group.label);
      if (ref.includes("/"))
        named.push({ place, name: ref });
      else
        byId.push({ place, id: ref });
    });
  });
  const checked = await checkNamedRepos(first.client, first.token.label, named, {
    sourceOwners: owners.map((owner) => owner.databaseId),
    namedOwners: input.config.named.owners,
    talliedOwner: input.talliedOwner
  });
  const problems = [...checked.problems];
  for (const want of [...checked.repos, ...byId]) {
    let entry = entries.get(want.id);
    let fork = false;
    for (const source of sources) {
      if (entry !== undefined)
        break;
      const [repo] = await reposById(source.client, source.token.label, [want.id]);
      if (repo === undefined)
        continue;
      if (repo.fork) {
        fork = true;
        break;
      }
      entry = { repo, source, groups: new Set, clone: false };
      entries.set(repo.id, entry);
    }
    const group = groupAt.get(want.place);
    if (entry === undefined || group === undefined) {
      problems.push(`${want.place}: ${fork ? "that repo is a fork" : "no source can see a repo with that ID"}`);
      continue;
    }
    entry.groups.add(group);
    entry.clone = !entry.repo.empty;
  }
  return problems;
}
async function scopedNameProblems(input, sources, owners) {
  const named = input.config.cards.scoped.flatMap((entry, i) => ("repo" in entry) && entry.repo.includes("/") ? [{ place: `cards.scoped[${i}].repo`, name: entry.repo }] : []);
  if (named.length === 0)
    return [];
  const first = sources[0];
  const checked = await checkNamedRepos(first.client, first.token.label, named, {
    sourceOwners: owners.map((owner) => owner.databaseId),
    namedOwners: input.config.named.owners,
    talliedOwner: input.talliedOwner
  });
  return [...checked.problems];
}
function listedPublicIdProblems(config, entries, unnamedOwnerIds) {
  const hiddenPublic = (id) => {
    const repo = entries.get(id)?.repo;
    return repo !== undefined && !repo.private && unnamedOwnerIds.has(repo.ownerDatabaseId);
  };
  const listed = [
    ...config.groups.flatMap((group, g) => group.repos.map((id, r) => ({ place: `groups[${g}].repos[${r}]`, id }))),
    ...config.private.anonymousRows.map((row, i) => ({ place: `private.anonymousRows[${i}]`, id: row.id })),
    ...config.named.repos.map((id, i) => ({ place: `named.repos[${i}]`, id })),
    ...config.cards.scoped.flatMap((entry, i) => ("repo" in entry) && !entry.repo.includes("/") ? [{ place: `cards.scoped[${i}].repo`, id: entry.repo }] : [])
  ];
  return listed.filter(({ id }) => hiddenPublic(id)).map(({ place }) => `${place}: a public repo of an owner not in named.owners; its node ID would show its name`);
}
function leakTerms(input, owners, shownOwners, viewer) {
  return {
    unnamedOwners: owners.filter((owner) => !shownOwners.has(owner.login.toLowerCase())).map((owner) => ({ login: owner.login, nodeId: owner.id })),
    emails: input.emails.map((email) => email.trim()).filter((email) => email !== "" && !isOwnNoreply(email, viewer.login))
  };
}
// packages/action/src/approval.ts
function approvesWidening(input) {
  return input.approveInput === "true" && approvalRefusal(input) === undefined;
}
function approvalRefusal(input) {
  if (input.approveInput !== "true")
    return;
  if (input.eventName !== "workflow_dispatch")
    return "this run wasn't started by hand";
  if (input.triggeringActor === "" || input.triggeringActor.toLowerCase() !== input.repositoryOwner.toLowerCase()) {
    return "this run wasn't started by the repo's owner";
  }
  if (input.defaultBranch === "")
    return "the run's event payload doesn't name the default branch";
  if (input.ref !== `refs/heads/${input.defaultBranch}`)
    return "this run isn't on the default branch";
  if (input.runAttempt === "")
    return "the run's attempt number (GITHUB_RUN_ATTEMPT) isn't set";
  if (input.runAttempt !== "1") {
    return "this run is a re-run, which keeps its first attempt's tallied.yml: start a new run";
  }
  return;
}
function defaultBranchOf(payload) {
  if (typeof payload !== "object" || payload === null)
    return "";
  const repository = payload.repository;
  if (typeof repository !== "object" || repository === null)
    return "";
  const branch = repository.default_branch;
  return typeof branch === "string" ? branch : "";
}

// packages/action/src/paths.ts
var DATA_FILE_PATH = "tallied.json";
var SUMMARY_PATH = "run summary";

// packages/action/src/baseline.ts
async function fetchBaseline(input) {
  const get = input.fetch ?? fetch;
  const timeout = input.timeoutMs ?? 30000;
  const maxBytes = input.maxBytes ?? MAX_DATA_FILE_BYTES;
  let site;
  try {
    const pages = await get(`${input.apiUrl}/repos/${input.repository}/pages`, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${input.token}`,
        "x-github-api-version": "2022-11-28"
      },
      redirect: "error",
      signal: AbortSignal.timeout(timeout)
    });
    if (pages.status === 404)
      return absent("this repo has no Pages site yet");
    if (!pages.ok)
      return failed(`the Pages API answered ${pages.status}`);
    const body = await pages.json();
    const htmlUrl = typeof body === "object" && body !== null ? body.html_url : undefined;
    if (typeof htmlUrl !== "string" || !htmlUrl.startsWith("https://")) {
      return failed("the Pages site has no HTTPS address: turn on Enforce HTTPS in Settings, then Pages");
    }
    site = new URL(htmlUrl.endsWith("/") ? htmlUrl : `${htmlUrl}/`);
  } catch (error) {
    return failed(`the Pages API ${requestError(error)}`);
  }
  try {
    const url = new URL(DATA_FILE_PATH, site);
    if (input.cacheKey !== undefined)
      url.searchParams.set("run", input.cacheKey);
    const response = await get(url, { redirect: "follow", signal: AbortSignal.timeout(timeout) });
    const landed = new URL(response.url === "" ? url : response.url);
    if (landed.protocol !== "https:" || landed.host !== site.host) {
      await response.body?.cancel();
      return failed(`the site redirected ${DATA_FILE_PATH} off its HTTPS host`);
    }
    if (response.status === 404)
      return absent(`the site has no ${DATA_FILE_PATH} yet`);
    if (!response.ok)
      return failed(`the site answered ${response.status} for ${DATA_FILE_PATH}`);
    const text = await readCapped(response, maxBytes);
    if (text === undefined)
      return failed(`the deployed ${DATA_FILE_PATH} is over ${maxBytes} bytes`);
    const read = readDataFile(text);
    if (!read.ok)
      return failed(`the deployed ${DATA_FILE_PATH} doesn't pass the data-file reader`);
    return { outcome: "found", file: read.value };
  } catch (error) {
    return failed(`the site's ${DATA_FILE_PATH} ${requestError(error)}`);
  }
}
function absent(reason) {
  return { outcome: "absent", reason };
}
function failed(reason) {
  return { outcome: "failed", reason };
}
function requestError(error) {
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError")
    return "timed out";
  if (name === "SyntaxError")
    return "answer wasn't JSON";
  return `request failed (${name || "unknown error"})`;
}

// packages/action/src/mask.ts
var MIN_MASKED_LENGTH = 3;
function privateTerms(collected) {
  const terms = new Set;
  for (const repo of collected.repos) {
    if (!repo.private)
      continue;
    const ids = [repo.id, repo.ownerId, repo.databaseId?.toString()];
    for (const term of [repo.name, ownerOf(repo.name), shortName(repo.name), ...ids]) {
      if (term !== undefined && term.length >= MIN_MASKED_LENGTH)
        terms.add(term);
    }
  }
  return [...terms].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}
function maskAll(terms, setSecret) {
  for (const term of new Set(terms))
    if (term.length >= MIN_MASKED_LENGTH)
      setSecret(term);
}
// packages/render-cards/src/check/allow.ts
var set = (...names) => new Set(names);
var ELEMENT_NAMES = [
  "svg",
  "g",
  "defs",
  "title",
  "desc",
  "metadata",
  "style",
  "symbol",
  "use",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "path",
  "text",
  "tspan",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "pattern",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComposite",
  "feDropShadow",
  "feFlood",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feOffset",
  "animate",
  "animateTransform",
  "set"
];
var ELEMENTS = new Set(ELEMENT_NAMES);
var TEXT_ELEMENTS = set("text", "tspan", "title", "desc", "metadata", "style");
var ALLOWED_CHILDREN = new Map([
  ["title", set()],
  ["desc", set()],
  ["metadata", set()],
  ["style", set()],
  ["text", set("tspan", "animate", "animateTransform", "set")],
  ["tspan", set("tspan", "animate", "animateTransform", "set")]
]);
var ANIMATION_ELEMENTS = set("animate", "animateTransform", "set");
var HREF_ELEMENTS = set("use", "linearGradient", "radialGradient", "pattern", "animate", "animateTransform", "set");
var NUMERIC_ATTRIBUTES = set("x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "fr", "dx", "dy", "width", "height", "offset", "viewBox", "points", "pathLength", "textLength", "stdDeviation", "k1", "k2", "k3", "k4", "values");
var KEYWORD_ATTRIBUTES = set("gradientUnits", "spreadMethod", "patternUnits", "patternContentUnits", "clipPathUnits", "maskUnits", "maskContentUnits", "filterUnits", "primitiveUnits", "preserveAspectRatio", "lengthAdjust", "in", "in2", "result", "mode", "operator", "type");
var TEXT_ATTRIBUTES = set("aria-label");
var ID_LIST_ATTRIBUTES = set("aria-labelledby", "aria-describedby");
var ROLES = set("img", "none", "presentation", "group", "list", "listitem", "graphics-document", "graphics-symbol");
var LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;
var ATTRIBUTE_UNITS = ["px", "em", "rem", "ex", "%"];
var TRANSFORM_ATTRIBUTES = set("transform", "gradientTransform", "patternTransform");
var ANIMATION_ATTRIBUTES = new Map([
  ["attributeName", "target"],
  ["begin", "timing"],
  ["end", "timing"],
  ["dur", "duration"],
  ["repeatDur", "duration"],
  ["repeatCount", "count"],
  ["keyTimes", "list"],
  ["keySplines", "list"],
  ["from", "value"],
  ["to", "value"],
  ["by", "value"],
  ["values", "value"]
]);
var ANIMATION_KEYWORDS = new Map([
  ["fill", set("freeze", "remove")],
  ["calcMode", set("discrete", "linear", "paced", "spline")],
  ["additive", set("replace", "sum")],
  ["accumulate", set("none", "sum")],
  ["restart", set("always", "whenNotActive", "never")],
  ["type", set("translate", "scale", "rotate", "skewX", "skewY")]
]);
var ANIMATABLE = set("opacity", "fill-opacity", "stroke-opacity", "stop-opacity", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "fill", "stroke", "stop-color", "visibility", "display", "x", "y", "width", "height", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2", "dx", "dy", "offset", "d");
var MAX_CARD_BYTES = 1048576;
var MAX_ELEMENTS = 4000;
var MAX_DEPTH = 32;
var MAX_FONT_URL_CHARS = 400000;
var FONT_DATA_URL = /^data:font\/(?:woff2|woff|ttf|otf);base64,[A-Za-z0-9+/]+={0,2}$/;
var ID_BODY = "[A-Za-z_][A-Za-z0-9_-]*";
var ID = new RegExp(`^${ID_BODY}$`);

// packages/render-cards/src/check/allow-css.ts
var set2 = (...names) => new Set(names);
var COLOR = ["rgb", "rgba", "hsl", "hsla"];
var TRANSFORM = [
  "matrix",
  "translate",
  "translatex",
  "translatey",
  "scale",
  "scalex",
  "scaley",
  "rotate",
  "skew",
  "skewx",
  "skewy"
];
var TIMING = ["cubic-bezier", "steps"];
var FILTER = ["blur", "brightness", "contrast", "drop-shadow", "grayscale", "opacity", "saturate", ...COLOR];
var spec = (functions, urls = "none", strings = false) => ({
  functions: new Set(functions),
  urls,
  strings
});
var PLAIN = spec([]);
var PAINT = spec(COLOR, "fragment");
var COLOR_VALUE = spec(COLOR);
var REFERENCE = spec([], "fragment");
var plain = (...names) => names.map((n) => [n, PLAIN]);
var oneOf3 = (...keywords) => ({ ...PLAIN, keywords: new Set(keywords) });
var BIDI_PROPERTIES = set2("direction", "unicode-bidi");
var PROPERTIES = new Map([
  ["fill", PAINT],
  ["stroke", PAINT],
  ["color", COLOR_VALUE],
  ["stop-color", COLOR_VALUE],
  ["flood-color", COLOR_VALUE],
  ["lighting-color", COLOR_VALUE],
  ["filter", spec(FILTER, "fragment")],
  ["mask", REFERENCE],
  ["clip-path", REFERENCE],
  ["font-family", spec([], "none", true)],
  ["transform", spec(TRANSFORM)],
  ["animation", spec(TIMING)],
  ["animation-timing-function", spec(TIMING)],
  ["direction", oneOf3("ltr", "rtl")],
  ["unicode-bidi", oneOf3("isolate", "plaintext")],
  ...plain("opacity", "fill-opacity", "stroke-opacity", "stop-opacity", "flood-opacity", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "stroke-linecap", "stroke-linejoin", "fill-rule", "clip-rule", "font-size", "font-weight", "font-style", "font-variant-numeric", "letter-spacing", "word-spacing", "text-anchor", "dominant-baseline", "alignment-baseline", "baseline-shift", "text-decoration", "visibility", "display", "overflow", "paint-order", "vector-effect", "shape-rendering", "text-rendering", "color-interpolation-filters", "mix-blend-mode", "isolation", "transform-origin", "transform-box", "animation-name", "animation-duration", "animation-delay", "animation-iteration-count", "animation-direction", "animation-fill-mode")
]);
var FONT_FACE_PROPERTIES = new Map([
  ["font-family", spec([], "none", true)],
  ["src", spec(["format"], "font", true)],
  ...plain("font-weight", "font-style", "font-display")
]);
var PRESENTATION_ATTRIBUTES = new Map([...PROPERTIES].filter(([name]) => !name.startsWith("animation") && name !== "transform"));
var UNITS = set2("px", "em", "rem", "ex", "ch", "pt", "deg", "rad", "grad", "turn", "s", "ms", "fr");
var PSEUDO_CLASSES = set2("root", "first-child", "last-child", "only-child", "first-of-type", "last-of-type", "only-of-type");
var PSEUDO_CLASS_FUNCTIONS = set2("nth-child", "nth-last-child", "nth-of-type", "nth-last-of-type");
var SELECTOR_DELIMS = set2("*", ">", "+", "~");
var AT_RULES = set2("font-face", "keyframes", "media");
var MEDIA_FEATURES = new Map([
  ["prefers-reduced-motion", set2("reduce", "no-preference")],
  ["prefers-color-scheme", set2("light", "dark")],
  ["prefers-contrast", set2("more", "less", "no-preference")],
  ["forced-colors", set2("active", "none")]
]);

// packages/render-cards/src/check/violations.ts
class CardSyntaxError extends Error {
  rule;
  line;
  constructor(rule, line) {
    super(rule);
    this.rule = rule;
    this.line = line;
  }
}

// packages/render-cards/src/check/css.ts
function parseCss(text, line) {
  return group(tokenize(text, line), line);
}
var NUMBER_PATTERN = "[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
var NUMBER = new RegExp(NUMBER_PATTERN, "y");
function tokenize(input, line) {
  const s = input.replace(/\r\n|[\r\f]/g, `
`).replace(/\0/g, "�");
  const fail = (rule) => {
    throw new CardSyntaxError(rule, line);
  };
  const tokens = [];
  let i = 0;
  const at = (k) => s.charAt(k);
  const isNameStart = (c) => /[A-Za-z_]/.test(c) || c !== "" && c.charCodeAt(0) >= 128;
  const isName = (c) => isNameStart(c) || /[0-9-]/.test(c);
  const validEscape = (k) => at(k) === "\\" && k + 1 < s.length && at(k + 1) !== `
`;
  const startsIdent = (k) => {
    const c = at(k);
    if (c === "-")
      return isNameStart(at(k + 1)) || at(k + 1) === "-" || validEscape(k + 1);
    return isNameStart(c) || validEscape(k);
  };
  const readEscape = () => {
    const hex = /^[0-9a-fA-F]{1,6}/.exec(s.slice(i, i + 6));
    if (hex !== null) {
      i += hex[0].length;
      if (/[ \t\n]/.test(at(i)))
        i++;
      const code = Number.parseInt(hex[0], 16);
      return code === 0 || code >= 55296 && code <= 57343 || code > 1114111 ? "�" : String.fromCodePoint(code);
    }
    if (i >= s.length)
      return "�";
    const c = String.fromCodePoint(s.codePointAt(i) ?? 65533);
    i += c.length;
    return c;
  };
  const name = () => {
    let out = "";
    for (;; ) {
      if (isName(at(i))) {
        out += at(i);
        i++;
      } else if (validEscape(i)) {
        i++;
        out += readEscape();
      } else
        return out;
    }
  };
  const str = (quote) => {
    let out = "";
    for (;; ) {
      if (i >= s.length)
        fail("css-syntax");
      const c = at(i);
      if (c === quote) {
        i++;
        return out;
      }
      if (c === `
`)
        fail("css-syntax");
      if (c === "\\") {
        i++;
        if (at(i) === `
`)
          i++;
        else
          out += readEscape();
      } else {
        out += c;
        i++;
      }
    }
  };
  const url = () => {
    let out = "";
    for (;; ) {
      const c = at(i);
      if (i >= s.length)
        fail("css-syntax");
      if (c === ")") {
        i++;
        return out;
      }
      if (/[ \t\n]/.test(c)) {
        while (/[ \t\n]/.test(at(i)))
          i++;
        if (at(i) !== ")")
          fail("css-syntax");
        continue;
      }
      if (c === '"' || c === "'" || c === "(" || isNonPrintable(c))
        fail("css-syntax");
      if (c === "\\") {
        if (!validEscape(i))
          fail("css-syntax");
        i++;
        out += readEscape();
      } else {
        out += c;
        i++;
      }
    }
  };
  const numeric = () => {
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(s);
    if (m === null)
      return fail("css-syntax");
    i += m[0].length;
    const value = Number(m[0]);
    if (startsIdent(i))
      tokens.push({ type: "dimension", value, unit: name() });
    else if (at(i) === "%") {
      i++;
      tokens.push({ type: "percentage", value });
    } else
      tokens.push({ type: "number", value });
  };
  const startsNumber = (k) => {
    const c = at(k);
    if (/[0-9]/.test(c))
      return true;
    if (c === ".")
      return /[0-9]/.test(at(k + 1));
    if (c === "+" || c === "-")
      return /[0-9]/.test(at(k + 1)) || at(k + 1) === "." && /[0-9]/.test(at(k + 2));
    return false;
  };
  const identLike = () => {
    const value = name();
    if (at(i) !== "(") {
      tokens.push({ type: "ident", value });
      return;
    }
    i++;
    if (value.toLowerCase() === "url") {
      let k = i;
      while (/[ \t\n]/.test(at(k)))
        k++;
      if (at(k) !== '"' && at(k) !== "'") {
        i = k;
        tokens.push({ type: "url", value: url() });
        return;
      }
    }
    tokens.push({ type: "function", value });
  };
  const singles = {
    ":": "colon",
    ";": "semicolon",
    ",": "comma",
    "(": "(",
    ")": ")",
    "[": "[",
    "]": "]",
    "{": "{",
    "}": "}"
  };
  while (i < s.length) {
    const c = at(i);
    if (/[ \t\n]/.test(c)) {
      while (/[ \t\n]/.test(at(i)))
        i++;
      tokens.push({ type: "whitespace" });
    } else if (c === "/" && at(i + 1) === "*")
      fail("css-comment");
    else if (s.startsWith("<!--", i) || s.startsWith("-->", i))
      fail("css-comment");
    else if (c === '"' || c === "'") {
      i++;
      tokens.push({ type: "string", value: str(c) });
    } else if (c === "#" && (isName(at(i + 1)) || validEscape(i + 1))) {
      i++;
      const isId = startsIdent(i);
      tokens.push({ type: "hash", value: name(), isId });
    } else if (startsNumber(i))
      numeric();
    else if (startsIdent(i))
      identLike();
    else if (c === "@" && startsIdent(i + 1)) {
      i++;
      tokens.push({ type: "at-keyword", value: name() });
    } else if (c === "\\")
      fail("css-syntax");
    else {
      const single = singles[c];
      const char = String.fromCodePoint(s.codePointAt(i) ?? 65533);
      i += char.length;
      tokens.push(single === undefined ? { type: "delim", value: char } : { type: single });
    }
  }
  return tokens;
}
var CLOSE = { "(": ")", "[": "]", "{": "}" };
function group(tokens, line) {
  let i = 0;
  const fail = (rule = "css-syntax") => {
    throw new CardSyntaxError(rule, line);
  };
  const until = (close, depth) => {
    if (depth > MAX_DEPTH)
      fail("nesting");
    const items = [];
    for (;; ) {
      const t = tokens[i++];
      if (t === undefined)
        return close === undefined ? items : fail();
      if (t.type === ")" || t.type === "]" || t.type === "}") {
        if (t.type !== close)
          fail();
        return items;
      }
      if (t.type === "(" || t.type === "[" || t.type === "{") {
        items.push({ type: "block", open: t.type, items: until(CLOSE[t.type], depth + 1) });
      } else if (t.type === "function") {
        items.push({ type: "call", name: t.value, items: until(")", depth + 1) });
      } else
        items.push(t);
    }
  };
  return until(undefined, 0);
}
function isNonPrintable(c) {
  const code = c.charCodeAt(0);
  return code <= 8 || code === 11 || code >= 14 && code <= 31 || code === 127;
}

// packages/render-cards/src/check/css-check.ts
function checkStylesheet(items, report, line, inMedia = false) {
  let i = 0;
  while (i < items.length) {
    const item = items[i];
    if (item === undefined)
      break;
    if (item.type === "whitespace") {
      i++;
      continue;
    }
    const start = i;
    while (i < items.length && !isBlock(items[i], "{") && items[i]?.type !== "semicolon")
      i++;
    const ender = items[i];
    i++;
    if (ender === undefined || ender.type !== "block") {
      report.add(item.type === "at-keyword" ? "css-at-rule" : "css-syntax", line);
      return;
    }
    const prelude = items.slice(start, i - 1);
    if (item.type === "at-keyword")
      atRule(item.value.toLowerCase(), prelude.slice(1), ender.items, report, line, inMedia);
    else {
      checkSelector(prelude, report, line);
      checkDeclarations(ender.items, PROPERTIES, report, line);
    }
  }
}
function atRule(name, prelude, block, report, line, inMedia) {
  if (!AT_RULES.has(name) || inMedia) {
    report.add("css-at-rule", line);
  } else if (name === "font-face") {
    if (!report.fontFaces)
      report.add("font-source", line);
    if (prelude.some((c) => c.type !== "whitespace"))
      report.add("css-at-rule", line);
    checkDeclarations(block, FONT_FACE_PROPERTIES, report, line);
  } else if (name === "keyframes") {
    const named = prelude.filter((c) => c.type !== "whitespace");
    if (named.length !== 1 || named[0]?.type !== "ident")
      report.add("css-at-rule", line);
    checkKeyframes(block, report, line);
  } else {
    if (!isMediaQuery(prelude))
      report.add("css-at-rule", line);
    checkStylesheet(block, report, line, true);
  }
}
function isMediaQuery(prelude) {
  const parts = prelude.filter((c) => c.type !== "whitespace");
  if (parts.length === 0)
    return false;
  return parts.every((part, k) => {
    if (k % 2 === 1)
      return part.type === "ident" && part.value.toLowerCase() === "and";
    if (!isBlock(part, "("))
      return false;
    const inner = part.items.filter((c) => c.type !== "whitespace");
    const [feature, colon, value] = inner;
    return inner.length === 3 && feature?.type === "ident" && colon?.type === "colon" && value?.type === "ident" && MEDIA_FEATURES.get(feature.value.toLowerCase())?.has(value.value.toLowerCase()) === true;
  }) && parts.length % 2 === 1;
}
function checkKeyframes(items, report, line) {
  let i = 0;
  while (i < items.length) {
    const start = i;
    while (i < items.length && !isBlock(items[i], "{"))
      i++;
    const block = items[i];
    const selector = items.slice(start, i).filter((c) => c.type !== "whitespace");
    i++;
    if (block === undefined || block.type !== "block") {
      if (selector.length > 0)
        report.add("css-syntax", line);
      return;
    }
    const valid = selector.length > 0 && selector.every((c, k) => k % 2 === 1 ? c.type === "comma" : c.type === "percentage" || c.type === "ident" && ["from", "to"].includes(c.value.toLowerCase()));
    if (!valid)
      report.add("css-selector", line);
    checkDeclarations(block.items, PROPERTIES, report, line);
  }
}
function checkSelector(prelude, report, line) {
  if (!isAllowedSelector(prelude))
    report.add("css-selector", line);
}
function isAllowedSelector(prelude) {
  if (!prelude.some((c) => c.type !== "whitespace" && c.type !== "comma"))
    return false;
  for (let k = 0;k < prelude.length; k++) {
    const c = prelude[k];
    if (c === undefined)
      break;
    const next = prelude[k + 1];
    if (c.type === "whitespace" || c.type === "comma")
      continue;
    if (c.type === "ident") {
      if (!ELEMENTS.has(c.value))
        return false;
    } else if (c.type === "hash") {
      if (!ID.test(c.value))
        return false;
    } else if (c.type === "delim" && c.value === ".") {
      if (next?.type !== "ident" || !ID.test(next.value))
        return false;
      k++;
    } else if (c.type === "delim" && SELECTOR_DELIMS.has(c.value)) {} else if (c.type === "colon") {
      const structural = next?.type === "ident" && PSEUDO_CLASSES.has(next.value.toLowerCase()) || next?.type === "call" && PSEUDO_CLASS_FUNCTIONS.has(next.name.toLowerCase()) && isAnPlusB(next.items);
      if (!structural)
        return false;
      k++;
    } else
      return false;
  }
  return true;
}
function isAnPlusB(items) {
  return items.every((c) => c.type === "whitespace" || c.type === "number" || c.type === "dimension" && /^n(?:-\d*)?$/i.test(c.unit) || c.type === "ident" && /^(?:odd|even|-?n(?:-\d*)?)$/i.test(c.value) || c.type === "delim" && (c.value === "+" || c.value === "-"));
}
function checkDeclarations(items, allowed, report, line) {
  let start = 0;
  for (let k = 0;k <= items.length; k++) {
    if (k < items.length && items[k]?.type !== "semicolon")
      continue;
    const part = trim(items.slice(start, k));
    start = k + 1;
    if (part.length === 0)
      continue;
    const [name, ...rest] = part;
    const value = trim(dropLeading(rest, "whitespace"));
    if (name?.type !== "ident" || value[0]?.type !== "colon") {
      report.add("css-syntax", line);
      continue;
    }
    const property = name.value.toLowerCase();
    const spec = allowed.get(property);
    if (spec === undefined || !report.bidiProperties && BIDI_PROPERTIES.has(property)) {
      report.add("css-property", line);
      continue;
    }
    checkValue(value.slice(1), spec, report, line);
  }
}
function checkValue(items, spec, report, line) {
  if (spec.keywords !== undefined) {
    const words = items.filter((c) => c.type !== "whitespace");
    const only = words[0];
    if (words.length !== 1 || only?.type !== "ident" || !spec.keywords.has(only.value.toLowerCase())) {
      report.add("css-value", line);
    }
    return;
  }
  for (const c of items) {
    switch (c.type) {
      case "whitespace":
      case "comma":
      case "number":
      case "percentage":
      case "hash":
        break;
      case "dimension":
        if (!UNITS.has(c.unit.toLowerCase()))
          report.add("css-value", line);
        break;
      case "ident":
        if (c.value.startsWith("--"))
          report.add("css-value", line);
        break;
      case "string":
        if (!spec.strings)
          report.add("css-value", line);
        break;
      case "delim":
        if (c.value !== "/")
          report.add("css-value", line);
        break;
      case "url":
        checkUrl(c.value, spec, report, line);
        break;
      case "call": {
        const name = c.name.toLowerCase();
        if (name === "url") {
          const args = c.items.filter((a) => a.type !== "whitespace");
          const only = args[0];
          if (args.length === 1 && only?.type === "string")
            checkUrl(only.value, spec, report, line);
          else
            report.add("css-url", line);
        } else if (!spec.functions.has(name))
          report.add("css-function", line);
        else if (name === "format") {
          if (c.items.some((a) => a.type !== "whitespace" && a.type !== "string"))
            report.add("css-value", line);
        } else
          checkValue(c.items, { ...spec, strings: false }, report, line);
        break;
      }
      default:
        report.add("css-value", line);
    }
  }
}
function checkUrl(url, spec, report, line) {
  if (spec.urls === "fragment" && url.startsWith("#") && ID.test(url.slice(1))) {
    report.reference(url.slice(1), line);
  } else if (spec.urls === "font") {
    const ok = url.length <= MAX_FONT_URL_CHARS && FONT_DATA_URL.test(url) && report.embeddedFonts.has(url);
    if (!ok)
      report.add("font-source", line);
  } else
    report.add("css-url", line);
}
function isBlock(c, open) {
  return c?.type === "block" && c.open === open;
}
function dropLeading(items, type) {
  let k = 0;
  while (items[k]?.type === type)
    k++;
  return items.slice(k);
}
function trim(items) {
  let end = items.length;
  while (end > 0 && items[end - 1]?.type === "whitespace")
    end--;
  return dropLeading(items.slice(0, end), "whitespace");
}

// packages/render-cards/src/escape.ts
var TEXT = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
var ATTRIBUTE = { ...TEXT, '"': "&quot;", "'": "&apos;", "\t": "&#9;" };
var BIDI_CONTROLS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
function bidiSafe(text) {
  return text.replace(BIDI_CONTROLS, "").replace(/[\n\r\u0085\u2029]/g, " ");
}
function escapeText(text) {
  return replaceable(bidiSafe(text)).replace(/[&<>]/g, (c) => TEXT[c] ?? c);
}
function escapeAttribute(text) {
  return replaceable(bidiSafe(text)).replace(/[&<>"'\t]/g, (c) => ATTRIBUTE[c] ?? c);
}
function isXmlChar(code) {
  return code === 9 || code === 10 || code === 13 || code >= 32 && code <= 55295 || code >= 57344 && code <= 65533 || code >= 65536 && code <= 1114111;
}
function replaceable(text) {
  let out = "";
  for (const c of text)
    out += isXmlChar(c.codePointAt(0) ?? 0) ? c : "�";
  return out;
}

// packages/render-cards/src/check/xml.ts
var SVG_NS = "http://www.w3.org/2000/svg";
var XLINK_NS = "http://www.w3.org/1999/xlink";
var NAME = /[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?/y;
var REFERENCE_SCAN = 12;
var PREDEFINED = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
function parseXml(source) {
  return new Reader(source).document();
}

class Reader {
  s;
  i = 0;
  line = 1;
  xlink = false;
  constructor(source) {
    this.s = source;
  }
  document() {
    this.whitespace();
    if (!this.s.startsWith("<", this.i))
      this.fail("xml-syntax");
    this.refuseMarkupDeclarations();
    const root = this.element(1);
    this.whitespace();
    if (this.i < this.s.length) {
      this.refuseMarkupDeclarations();
      this.fail("xml-syntax");
    }
    return root;
  }
  element(depth) {
    const isRoot = depth === 1;
    if (depth > MAX_DEPTH)
      this.fail("nesting");
    const line = this.line;
    this.expect("<");
    const qname = this.name();
    const attributes = [];
    const seen = new Set;
    let declaresSvg = false;
    let declaresXlink = false;
    for (;; ) {
      const hadSpace = this.whitespace();
      const c = this.s.charAt(this.i);
      if (c === ">" || c === "/")
        break;
      if (!hadSpace)
        this.fail("xml-syntax");
      const attrLine = this.line;
      const attrName = this.name();
      this.whitespace();
      this.expect("=");
      this.whitespace();
      const value = this.attributeValue();
      if (seen.has(attrName))
        this.fail("xml-syntax");
      seen.add(attrName);
      if (attrName === "xmlns" || attrName.startsWith("xmlns:")) {
        if (!isRoot)
          this.fail("namespace");
        if (attrName === "xmlns" && value === SVG_NS)
          declaresSvg = true;
        else if (attrName === "xmlns:xlink" && value === XLINK_NS)
          declaresXlink = true;
        else
          this.fail("namespace");
        continue;
      }
      const colon = attrName.indexOf(":");
      if (colon < 0) {
        attributes.push({ xlink: false, name: attrName, value, line: attrLine });
        continue;
      }
      const prefix = attrName.slice(0, colon);
      if (prefix === "xml")
        this.fail("xml-attribute");
      if (prefix !== "xlink")
        this.fail("namespace");
      attributes.push({ xlink: true, name: attrName.slice(colon + 1), value, line: attrLine });
    }
    if (qname.includes(":"))
      this.fail("namespace");
    if (isRoot) {
      if (!declaresSvg)
        this.fail("namespace");
      this.xlink = declaresXlink;
    }
    if (!this.xlink && attributes.some((a) => a.xlink))
      this.fail("namespace");
    if (this.s.startsWith("/>", this.i)) {
      this.i += 2;
      return { kind: "element", name: qname, attributes, children: [], line };
    }
    this.expect(">");
    const children = [];
    for (;; ) {
      if (this.i >= this.s.length)
        this.fail("xml-syntax");
      if (this.s.startsWith("</", this.i))
        break;
      if (this.s.startsWith("<", this.i)) {
        this.refuseMarkupDeclarations();
        children.push(this.element(depth + 1));
      } else {
        children.push(this.text());
      }
    }
    this.i += 2;
    if (this.name() !== qname)
      this.fail("xml-syntax");
    this.whitespace();
    this.expect(">");
    return { kind: "element", name: qname, attributes, children, line };
  }
  text() {
    const line = this.line;
    let out = "";
    while (this.i < this.s.length && this.s.charAt(this.i) !== "<") {
      if (this.s.startsWith("]]>", this.i))
        this.fail("xml-syntax");
      const c = this.s.charAt(this.i);
      out += c === "&" ? this.reference() : this.char();
    }
    return { kind: "text", text: out, line };
  }
  attributeValue() {
    const quote = this.s.charAt(this.i);
    if (quote !== '"' && quote !== "'")
      this.fail("xml-syntax");
    this.i++;
    let out = "";
    for (;; ) {
      if (this.i >= this.s.length)
        this.fail("xml-syntax");
      const c = this.s.charAt(this.i);
      if (c === quote)
        break;
      if (c === "<")
        this.fail("xml-syntax");
      if (c === "&")
        out += this.reference();
      else {
        const read = this.char();
        out += read === "\t" || read === `
` ? " " : read;
      }
    }
    this.i++;
    return out;
  }
  char() {
    const code = this.s.codePointAt(this.i) ?? 0;
    const c = String.fromCodePoint(code);
    if (code === 13 || !isXmlChar(code))
      this.fail("xml-character");
    if (code === 10)
      this.line++;
    this.i += c.length;
    return c;
  }
  reference() {
    const end = this.s.indexOf(";", this.i);
    if (end < 0 || end - this.i > REFERENCE_SCAN)
      this.fail("xml-entity");
    const body = this.s.slice(this.i + 1, end);
    this.i = end + 1;
    const named = PREDEFINED[body];
    if (named !== undefined)
      return named;
    let code;
    if (/^#x[0-9a-fA-F]{1,6}$/.test(body))
      code = Number.parseInt(body.slice(2), 16);
    else if (/^#[0-9]{1,7}$/.test(body))
      code = Number.parseInt(body.slice(1), 10);
    else
      return this.fail("xml-entity");
    if (!isXmlChar(code))
      this.fail("xml-character");
    return String.fromCodePoint(code);
  }
  refuseMarkupDeclarations() {
    const rest = this.s.slice(this.i, this.i + 9);
    if (rest.startsWith("<!--"))
      this.fail("xml-comment");
    if (rest.startsWith("<![CDATA["))
      this.fail("xml-cdata");
    if (rest.startsWith("<?"))
      this.fail("xml-processing-instruction");
    if (rest.toUpperCase().startsWith("<!DOCTYPE"))
      this.fail("xml-doctype");
    if (rest.startsWith("<!"))
      this.fail("xml-syntax");
  }
  name() {
    NAME.lastIndex = this.i;
    const m = NAME.exec(this.s);
    if (m === null)
      return this.fail("xml-syntax");
    this.i += m[0].length;
    return m[0];
  }
  whitespace() {
    const start = this.i;
    for (;; ) {
      const c = this.s.charAt(this.i);
      if (c === " " || c === "\t")
        this.i++;
      else if (c === `
`) {
        this.i++;
        this.line++;
      } else if (c === "\r")
        this.fail("xml-character");
      else
        break;
    }
    return this.i > start;
  }
  expect(text) {
    if (!this.s.startsWith(text, this.i))
      this.fail("xml-syntax");
    this.i += text.length;
  }
  fail(rule) {
    throw new CardSyntaxError(rule, this.line);
  }
}
function writeXml(root) {
  const usesXlink = someXlink(root);
  return write(root, usesXlink ? ` xmlns="${SVG_NS}" xmlns:xlink="${XLINK_NS}"` : ` xmlns="${SVG_NS}"`);
}
function write(element, declarations) {
  const attributes = element.attributes.map((a) => ` ${a.xlink ? "xlink:" : ""}${a.name}="${escapeAttribute(a.value)}"`).join("");
  const open = `<${element.name}${declarations}${attributes}`;
  if (element.children.length === 0)
    return `${open}/>`;
  const inner = element.children.map((c) => c.kind === "text" ? escapeText(c.text) : write(c, "")).join("");
  return `${open}>${inner}</${element.name}>`;
}
function someXlink(element) {
  return element.attributes.some((a) => a.xlink) || element.children.some((c) => c.kind === "element" && someXlink(c));
}

// packages/render-cards/src/check/check-card.ts
var NUMBER2 = `${NUMBER_PATTERN}(?:${ATTRIBUTE_UNITS.join("|")})?`;
var NUMERIC = new RegExp(`^\\s*${NUMBER2}(?:(?:\\s*,\\s*|\\s+)${NUMBER2})*\\s*$`);
var NUMERIC_LIST = new RegExp(`^\\s*${NUMBER2}(?:(?:\\s*[,;]\\s*|\\s+)${NUMBER2})*\\s*;?\\s*$`);
var PATH_DATA = /^[MmZzLlHhVvCcSsQqTtAa0-9eE.,+\-\s]+$/;
var KEYWORDS = /^\s*[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z][A-Za-z0-9-]*)*\s*$/;
var CLASS = new RegExp(`^\\s*${ID_BODY}(?:\\s+${ID_BODY})*\\s*$`);
var CLOCK = "(?:(?:\\d+:)?\\d+:\\d{2}(?:\\.\\d+)?|\\d+(?:\\.\\d+)?(?:h|min|s|ms)?)";
var TIMING_VALUE = new RegExp(`^(?:[+-]?\\s*${CLOCK}|(${ID_BODY})\\.(?:begin|end)(?:\\s*[+-]\\s*${CLOCK})?)$`);
var DURATION = new RegExp(`^\\s*(?:${CLOCK}|indefinite)\\s*$`);
var REPEAT_COUNT = /^\s*(?:\d+(?:\.\d+)?|\.\d+|indefinite)\s*$/;
function checkCard(svg, options = {}) {
  if (new TextEncoder().encode(svg).length > MAX_CARD_BYTES)
    return failed2("size", 0);
  let root;
  try {
    root = parseXml(svg);
  } catch (error) {
    if (error instanceof CardSyntaxError)
      return failed2(error.rule, error.line);
    throw error;
  }
  const violations = [];
  const references = [];
  const report = {
    add: (rule, line) => violations.push({ rule, line }),
    reference: (id, line) => references.push({ id, line }),
    embeddedFonts: new Set(options.embeddedFonts ?? []),
    fontFaces: true,
    bidiProperties: true
  };
  const elements = allElements(root);
  if (elements.length > MAX_ELEMENTS)
    return failed2("element-count", 0);
  const ids = collectIds(elements, report);
  if (root.name !== "svg")
    report.add("element", root.line);
  checkElement(root, report);
  for (const r of references)
    if (!ids.has(r.id))
      report.add("reference", r.line);
  if (violations.length > 0)
    return { ok: false, violations };
  const out = writeXml(root);
  if (new TextEncoder().encode(out).length > MAX_CARD_BYTES)
    return failed2("size", 0);
  try {
    if (writeXml(parseXml(out)) !== out)
      return failed2("rewrite", 0);
  } catch (error) {
    if (!(error instanceof CardSyntaxError))
      throw error;
    return failed2("rewrite", 0);
  }
  return { ok: true, svg: out };
}
function failed2(rule, line) {
  return { ok: false, violations: [{ rule, line }] };
}
function allElements(root) {
  const out = [];
  const visit = (e) => {
    out.push(e);
    for (const c of e.children)
      if (c.kind === "element")
        visit(c);
  };
  visit(root);
  return out;
}
function collectIds(elements, report) {
  const ids = new Set;
  for (const e of elements) {
    for (const a of e.attributes) {
      if (a.xlink || a.name !== "id")
        continue;
      if (!ID.test(a.value))
        report.add("attribute-value", a.line);
      else if (ids.has(a.value))
        report.add("duplicate-id", a.line);
      ids.add(a.value);
    }
  }
  return ids;
}
function checkElement(element, report) {
  if (!ELEMENTS.has(element.name)) {
    report.add("element", element.line);
    return;
  }
  const allowedChildren = ALLOWED_CHILDREN.get(element.name);
  for (const child of element.children) {
    if (child.kind === "text") {
      if (!TEXT_ELEMENTS.has(element.name) && child.text.trim() !== "")
        report.add("text-outside-text", child.line);
    } else if (allowedChildren !== undefined && !allowedChildren.has(child.name)) {
      report.add("element", child.line);
    } else
      checkElement(child, report);
  }
  if (element.name === "style")
    checkStyleElement(element, report);
  if (ANIMATION_ELEMENTS.has(element.name))
    checkAnimation(element, report);
  else
    for (const a of element.attributes)
      checkAttribute(element, a, report);
}
function checkStyleElement(element, report) {
  if (element.attributes.length > 0)
    report.add("attribute", element.line);
  const css = element.children.map((c) => c.kind === "text" ? c.text : "").join("");
  withCss(report, element.line, () => checkStylesheet(parseCss(css, element.line), report, element.line));
}
function checkAttribute(element, a, report) {
  const { name, value, line } = a;
  if (checkHref(element, a, report))
    return;
  if (name === "id")
    return;
  const presentation = PRESENTATION_ATTRIBUTES.get(name);
  if (presentation !== undefined || TRANSFORM_ATTRIBUTES.has(name)) {
    checkCssValue(value, presentation ?? transformSpec(), line, report);
    return;
  }
  if (name === "style") {
    withCss(report, line, () => checkDeclarations(parseCss(value, line), PROPERTIES, report, line));
    return;
  }
  if (ID_LIST_ATTRIBUTES.has(name)) {
    const ids = value.trim().split(/\s+/);
    for (const id of ids) {
      if (ID.test(id))
        report.reference(id, line);
      else
        report.add("attribute-value", line);
    }
    return;
  }
  const ok = valueMatches(name, value);
  if (ok === undefined)
    report.add("attribute", line);
  else if (!ok)
    report.add("attribute-value", line);
}
function checkHref(element, a, report) {
  if (!a.xlink && a.name !== "href")
    return false;
  if (a.name === "href" && HREF_ELEMENTS.has(element.name))
    checkFragment(a.value, a.line, report);
  else
    report.add("attribute", a.line);
  return true;
}
function valueMatches(name, value) {
  if (name === "class")
    return CLASS.test(value);
  if (name === "d")
    return PATH_DATA.test(value);
  if (name === "role")
    return ROLES.has(value.trim());
  if (name === "aria-hidden")
    return value === "true" || value === "false";
  if (name === "lang")
    return LANGUAGE_TAG.test(value);
  if (NUMERIC_ATTRIBUTES.has(name))
    return NUMERIC.test(value);
  if (KEYWORD_ATTRIBUTES.has(name))
    return KEYWORDS.test(value);
  if (TEXT_ATTRIBUTES.has(name))
    return true;
  return;
}
function checkAnimation(element, report) {
  const target = element.attributes.find((a) => !a.xlink && a.name === "attributeName");
  const isTransform = element.name === "animateTransform";
  const targetOk = target !== undefined && (isTransform ? target.value === "transform" : ANIMATABLE.has(target.value));
  if (!targetOk)
    report.add("animation-target", target?.line ?? element.line);
  for (const a of element.attributes) {
    const { name, value, line } = a;
    if (checkHref(element, a, report))
      continue;
    if (name === "id")
      continue;
    const kind = ANIMATION_ATTRIBUTES.get(name);
    if (kind === undefined) {
      const keywords = ANIMATION_KEYWORDS.get(name);
      if (keywords === undefined)
        report.add("attribute", line);
      else if (!keywords.has(value.trim()))
        report.add("attribute-value", line);
    } else if (kind === "timing")
      checkTiming(value, line, report);
    else if (kind === "duration") {
      if (!DURATION.test(value))
        report.add("animation-timing", line);
    } else if (kind === "count") {
      if (!REPEAT_COUNT.test(value))
        report.add("animation-timing", line);
    } else if (kind === "list") {
      if (!NUMERIC_LIST.test(value))
        report.add("attribute-value", line);
    } else if (kind === "value" && targetOk && target !== undefined) {
      checkAnimationValues(target.value, isTransform, value, line, report);
    }
  }
}
function checkTiming(value, line, report) {
  for (const part of value.split(";")) {
    const m = TIMING_VALUE.exec(part.trim());
    if (m === null)
      report.add("animation-timing", line);
    else if (m[1] !== undefined)
      report.reference(m[1], line);
  }
}
function checkAnimationValues(target, isTransform, value, line, report) {
  const parts = value.split(";");
  for (const [k, part] of parts.entries()) {
    if (part.trim() === "") {
      if (k !== parts.length - 1 || k === 0)
        report.add("attribute-value", line);
      continue;
    }
    if (isTransform) {
      if (!NUMERIC.test(part))
        report.add("attribute-value", line);
      continue;
    }
    if (target === "d") {
      if (!PATH_DATA.test(part))
        report.add("attribute-value", line);
      continue;
    }
    const spec = PRESENTATION_ATTRIBUTES.get(target);
    if (spec !== undefined)
      checkCssValue(part, spec, line, report);
    else if (!NUMERIC.test(part))
      report.add("attribute-value", line);
  }
}
function checkFragment(value, line, report) {
  if (value.startsWith("#") && ID.test(value.slice(1)))
    report.reference(value.slice(1), line);
  else
    report.add("reference", line);
}
function checkCssValue(value, spec, line, report) {
  withCss(report, line, () => checkValue(parseCss(value, line), spec, report, line));
}
function transformSpec() {
  const spec = PROPERTIES.get("transform");
  if (spec === undefined)
    throw new Error("allow-css.ts must list the transform property");
  return spec;
}
function withCss(report, line, run) {
  try {
    run();
  } catch (error) {
    if (!(error instanceof CardSyntaxError))
      throw error;
    report.add(error.rule, line);
  }
}
// packages/action/src/read-run.ts
function activityOf(result) {
  return {
    repos: result.repos,
    days: result.days,
    ...result.followers === undefined ? {} : { followers: result.followers }
  };
}
function publishingConfig(config, approved, approveWidening) {
  return approveWidening ? config : narrowToApproved(config, approved);
}
function readRun(input) {
  const parsed = readConfig(input.configText);
  if (!parsed.ok)
    return { ok: false, problems: parsed.issues.map((issue) => configProblem(input.configName, issue)) };
  const changes = wideningChanges(parsed.value, input.approved);
  const config = publishingConfig(parsed.value, input.approved, input.approveWidening);
  const collected = {
    generatedAt: toSeconds(input.now),
    timezone: config.timezone ?? DEFAULTS.timezone,
    repos: input.activity?.repos ?? [],
    days: input.activity?.days ?? [],
    ...input.activity?.followers === undefined ? {} : { followers: input.activity.followers }
  };
  const dataFile = publish(collected, config);
  const text = `${JSON.stringify(dataFile)}
`;
  const files = [{ path: DATA_FILE_PATH, text }];
  const baseline = input.baseline ?? (input.approved === undefined ? { outcome: "absent", reason: "no deployed tallied.json" } : { outcome: "found" });
  const summary = runSummary(changes, input.approveWidening, baseline, input.approvalRefusal);
  const maxBytes = input.maxDataFileBytes ?? MAX_DATA_FILE_BYTES;
  const bytes = new TextEncoder().encode(text).length;
  const problems = [
    ...(input.sourceProblems ?? []).map((problem) => /^(groups|private|named)\b/.test(problem) ? `${input.configName} ${problem}` : problem),
    ...bytes > maxBytes ? [`${DATA_FILE_PATH} is ${bytes} bytes, over the ${maxBytes}-byte limit its readers accept`] : [],
    ...leakTest({
      collected,
      config,
      dataFile,
      files: [...files, { path: SUMMARY_PATH, text: summary }],
      dataFilePath: DATA_FILE_PATH,
      terms: input.terms ?? { unnamedOwners: [], emails: [] },
      talliedOwner: input.talliedOwner
    }).map(leakProblem),
    ...files.flatMap(cardProblems)
  ];
  return problems.length === 0 ? { ok: true, config, collected, files, changes, wideningApproved: input.approveWidening, summary } : { ok: false, problems };
}
function runSummary(changes, wideningApproved, baseline, approvalRefusal) {
  const lines = ["## Tallied", ""];
  if (approvalRefusal !== undefined) {
    lines.push(`"Approve waiting changes" was ticked, but it can't approve this run: ${approvalRefusal}.`, "");
  }
  if (baseline.outcome === "found")
    lines.push("Approved settings: from the deployed tallied.json.");
  else if (baseline.outcome === "absent") {
    lines.push(wideningApproved ? `No approved settings before this run (${baseline.reason}).` : `No approved settings yet (${baseline.reason}), so nothing counts as approved.`);
  } else {
    lines.push(`The approved settings couldn't be read (${baseline.reason}); this run approved the config as written.`);
  }
  lines.push("");
  if (changes.length === 0) {
    lines.push("Everything in the config is approved; nothing is waiting.");
  } else if (wideningApproved) {
    lines.push(`Published ${changes.length} change(s) you approved on this run:`, "");
    for (const change of changes)
      lines.push(`- ${describeChange(change)}`);
  } else {
    lines.push(`${changes.length} change(s) in the config would show more, and are waiting for your approval:`, "");
    for (const change of changes)
      lines.push(`- ${describeChange(change)}`);
    lines.push("", "Everything else was published. To publish these too, check the config, then start a new run of this workflow " + 'from the Actions tab (Run workflow, not Re-run) on the default branch with "Approve waiting changes" ticked.');
  }
  return `${lines.join(`
`)}
`;
}
function toSeconds(date) {
  return `${date.toISOString().slice(0, 19)}Z`;
}
function configProblem(configName, issue) {
  return `${configName} ${issue.path || "/"}: ${issue.message}`;
}
function leakProblem(violation) {
  const where = "line" in violation ? `${violation.path}:${violation.line}` : violation.path;
  return `Leak test: ${violation.rule} in ${where}`;
}
function cardProblems(file) {
  if (!file.path.endsWith(".svg"))
    return [];
  const check = checkCard(file.text);
  return check.ok ? [] : check.violations.map((v) => `Card check: ${v.rule} in ${file.path}:${v.line}`);
}

// packages/action/src/workflow.ts
import { appendFileSync } from "node:fs";
import { EOL } from "node:os";
function escapeData(value) {
  return value.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll(`
`, "%0A");
}
function workflow(env = process.env, write = (text) => process.stdout.write(text), fail = () => {
  process.exitCode = 1;
}, append = (path, text) => appendFileSync(path, text)) {
  const command = (name, message) => write(`::${name}::${escapeData(message)}${EOL}`);
  return {
    getInput(name, required = false) {
      const value = (env[`INPUT_${name.replaceAll(" ", "_").toUpperCase()}`] ?? "").trim();
      if (required && value === "")
        throw new Error(`Input required and not supplied: ${name}`);
      return value;
    },
    setSecret: (value) => command("add-mask", value),
    info: (message) => write(`${message}${EOL}`),
    error: (message) => command("error", message),
    setFailed(message) {
      fail();
      command("error", message);
    },
    appendSummary(markdown) {
      const path = env.GITHUB_STEP_SUMMARY ?? "";
      if (path !== "")
        append(path, markdown.endsWith(`
`) ? markdown : `${markdown}
`);
    }
  };
}

// packages/action/src/write-branch.ts
import { cp, lstat, mkdtemp as mkdtemp2, readdir, rm as rm2 } from "node:fs/promises";
import { tmpdir as tmpdir2 } from "node:os";
import { join as join2 } from "node:path";
var BRANCH = "tallied";
var AUTHOR_NAME = "Tallied";
var AUTHOR_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";
var AUTHOR = `${AUTHOR_NAME} <${AUTHOR_EMAIL}>`;
async function writeBranch(input) {
  const entries = await publishableEntries(input.filesDir);
  const work = await mkdtemp2(join2(input.workRoot ?? tmpdir2(), "tallied-write-"));
  try {
    const local = input.allowLocal === true || input.remote.startsWith("file://");
    const git = gitIn(work, local ? undefined : input.token, local);
    await git("init", "--quiet");
    await git("remote", "add", "origin", input.remote);
    const exists = (await git("ls-remote", "--heads", "origin", `refs/heads/${BRANCH}`)).trim() !== "";
    if (exists) {
      await git("fetch", "--quiet", "--depth=1", "origin", `refs/heads/${BRANCH}`);
      await git("checkout", "--quiet", "-B", BRANCH, "FETCH_HEAD");
      await git("rm", "--quiet", "-r", "--ignore-unmatch", ".");
    } else {
      await git("checkout", "--quiet", "--orphan", BRANCH);
    }
    for (const entry of entries) {
      await cp(join2(input.filesDir, entry), join2(work, entry), { recursive: true });
    }
    await git("add", "--all");
    const staged = (await git("diff", "--cached", "--name-only")).trim();
    if (exists && staged === "")
      return { changed: false };
    await git("-c", `user.name=${AUTHOR_NAME}`, "-c", `user.email=${AUTHOR_EMAIL}`, "commit", "--quiet", "--author", AUTHOR, "--message", `chore(tallied): update stats for ${input.date}`);
    await git("push", "--quiet", "origin", `HEAD:refs/heads/${BRANCH}`);
    return { changed: true, commit: (await git("rev-parse", "HEAD")).trim() };
  } finally {
    await rm2(work, { recursive: true, force: true });
  }
}
async function publishableEntries(dir) {
  const entries = await readdir(dir);
  if (entries.length === 0)
    throw new Error("The files folder is empty: nothing to commit.");
  await refuseUnsafe(dir);
  return entries;
}
async function refuseUnsafe(dir) {
  for (const name of await readdir(dir)) {
    if (name.toLowerCase() === ".git")
      throw new Error("The files folder holds a .git entry; refusing to commit it.");
    const stat = await lstat(join2(dir, name));
    if (stat.isSymbolicLink())
      throw new Error("The files folder holds a symlink; refusing to commit it.");
    if (stat.isDirectory())
      await refuseUnsafe(join2(dir, name));
  }
}
function commandOf(args) {
  let index = 0;
  while (args[index] === "-c")
    index += 2;
  return args[index] ?? "git";
}
function gitIn(cwd, token, allowLocal) {
  const run = gitRunner({ home: cwd, token, allowLocal });
  return async (...args) => {
    try {
      return await run(cwd, args);
    } catch (error) {
      if (error instanceof GitError) {
        throw new Error(`Couldn't write the tallied branch (${commandOf(args)}: ${error.message}).`);
      }
      throw error;
    }
  };
}

// packages/action/src/main.ts
async function main(wf = workflow(), env = process.env, outside = {}) {
  const command = wf.getInput("command", true);
  const outDir = resolve2(wf.getInput("out-dir", true));
  const token = wf.getInput("token");
  if (token !== "")
    wf.setSecret(token);
  const repository = env.GITHUB_REPOSITORY ?? "";
  if (repository === "")
    throw new Error("GITHUB_REPOSITORY isn't set.");
  const now = outside.now ?? (() => new Date);
  if (command === "read")
    return read(wf, env, outside, now(), { configPath: wf.getInput("config", true), outDir, token, repository });
  if (command === "write")
    return write2(wf, env, now(), { outDir, token, repository });
  throw new Error(`Unknown command "${command}": use read or write.`);
}
async function read(wf, env, outside, now, inputs) {
  if (inputs.token === "")
    throw new Error("read needs the token input (the workflow's GITHUB_TOKEN) for the Pages API.");
  const approval = {
    eventName: env.GITHUB_EVENT_NAME ?? "",
    triggeringActor: env.GITHUB_TRIGGERING_ACTOR ?? "",
    repositoryOwner: env.GITHUB_REPOSITORY_OWNER ?? "",
    ref: env.GITHUB_REF ?? "",
    defaultBranch: defaultBranchOf(await readEvent(env.GITHUB_EVENT_PATH)),
    runAttempt: env.GITHUB_RUN_ATTEMPT ?? "",
    approveInput: wf.getInput("approve")
  };
  const approveWidening = approvesWidening(approval);
  const refusal = approvalRefusal(approval);
  const baseline = await fetchBaseline({
    apiUrl: env.GITHUB_API_URL ?? "https://api.github.com",
    repository: inputs.repository,
    token: inputs.token,
    cacheKey: env.GITHUB_RUN_ID ?? String(now.getTime()),
    ...outside.fetch === undefined ? {} : { fetch: outside.fetch }
  });
  if (baseline.outcome === "failed" && !approveWidening) {
    const ticked = refusal === undefined ? "" : `"Approve waiting changes" was ticked, but ${refusal}. `;
    wf.appendSummary(`## Tallied

Nothing was published: the approved settings couldn't be read (${baseline.reason}). The last ` + `deploy stays. ${ticked}If this keeps happening, start a new run of this workflow (Run workflow, not ` + `Re-run) on the default branch with "Approve waiting changes" ticked.
`);
    throw new Error(`Nothing was written: the approved settings couldn't be read (${baseline.reason}).`);
  }
  const configText = await readFile(inputs.configPath, "utf8");
  const approved = baseline.outcome === "found" ? baseline.file.settings : undefined;
  const talliedOwner = env.GITHUB_REPOSITORY_OWNER ?? "";
  const parsed = readConfig(configText);
  const fromSources = parsed.ok ? await collectSources(wf, env, outside, now, {
    config: publishingConfig(parsed.value, approved, approveWidening),
    talliedOwner
  }) : { sourceProblems: [] };
  const result = readRun({
    configText,
    configName: inputs.configPath,
    now,
    talliedOwner,
    approved,
    ...fromSources,
    baseline: baseline.outcome === "found" ? { outcome: "found" } : baseline,
    approveWidening,
    ...refusal === undefined ? {} : { approvalRefusal: refusal }
  });
  if (!result.ok) {
    for (const problem of result.problems)
      wf.error(problem);
    throw new Error(`Nothing was written: ${result.problems.length} problem(s) found.`);
  }
  for (const file of result.files) {
    const target = resolve2(inputs.outDir, file.path);
    if (!target.startsWith(inputs.outDir + sep))
      throw new Error("An output path points outside out-dir.");
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, file.text);
  }
  wf.appendSummary(result.summary);
  const waiting = result.wideningApproved ? 0 : result.changes.length;
  wf.info(`Wrote ${result.files.length} file(s); every check passed.` + (waiting > 0 ? ` ${waiting} change(s) are waiting for approval: see the job summary.` : ""));
}
async function collectSources(wf, env, outside, now, input) {
  const { config } = input;
  if (config.sources.length === 0)
    return { sourceProblems: [] };
  const emails = (env.TALLIED_EMAILS ?? "").split(/[,\n]/).map((email) => email.trim()).filter((email) => email !== "");
  const sources = config.sources.map((source) => ({
    label: source.label,
    secret: source.secret,
    token: env[source.secret] ?? "",
    ownerLogin: env[`${source.secret}_OWNER`]?.trim() || undefined
  }));
  maskAll([...sources.flatMap((s) => [s.token, s.ownerLogin ?? ""]), ...emails], wf.setSecret);
  const missing = sources.filter((source) => source.token === "");
  if (missing.length > 0) {
    return {
      sourceProblems: missing.map((source) => `source ${source.label}: ${source.secret} isn't set; add it to the read step's env`)
    };
  }
  try {
    const result = await (outside.collect ?? collect)({
      config,
      sources: sources.map(({ label, token, ownerLogin }) => ({ label, token, ownerLogin })),
      emails,
      talliedOwner: input.talliedOwner,
      now
    });
    maskAll([...privateTerms(result), ...result.terms.unnamedOwners.flatMap((owner) => [owner.login, owner.nodeId ?? ""])], wf.setSecret);
    return {
      activity: activityOf(result),
      terms: result.terms,
      sourceProblems: [...result.problems]
    };
  } catch (error) {
    if (error instanceof SourceError)
      return { sourceProblems: [error.message] };
    const kind = error instanceof Error && /^[A-Za-z]+$/.test(error.name) ? ` (${error.name})` : "";
    throw new Error(`Collecting from the sources failed unexpectedly${kind}; nothing was written.`);
  }
}
async function readEvent(path) {
  if (path === undefined || path === "")
    return;
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return;
  }
}
async function write2(wf, env, now, inputs) {
  const server = env.GITHUB_SERVER_URL ?? "https://github.com";
  const result = await writeBranch({
    filesDir: inputs.outDir,
    remote: `${server}/${inputs.repository}.git`,
    ...inputs.token === "" ? {} : { token: inputs.token },
    date: now.toISOString().slice(0, 10)
  });
  wf.info(result.changed ? `Committed ${result.commit} to the tallied branch.` : "Nothing changed; no commit.");
}

// packages/action/src/entry.ts
var wf = workflow();
main(wf).catch((error) => wf.setFailed(error instanceof Error ? error.message : String(error)));
