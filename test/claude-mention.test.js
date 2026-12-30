/**
 * @jest-environment node
 *
 * #213 — `_reusable-claude-mention.yml` starts nothing: the operator's webhook
 * answers a mention, and replies to none while a dispatch is named here.
 */
const { readWorkflow } = require("./workflow-file")

const { text, doc } = readWorkflow("_reusable-claude-mention.yml")
const stub = readWorkflow("claude-mention.yml").doc.jobs.dispatch

describe("#213 the shared mention hook starts nothing", () => {
  it("names no dispatch, no token and no gh call, in a comment or a step", () => {
    expect(text).not.toMatch(/workflow run|mention\.yml\b.*--repo|\bgh /)
    expect(text).not.toMatch(/secrets\.\w|github-script/)
    expect(doc.permissions).toEqual({})
  })

  it("has one job, which no stub's call can run", () => {
    expect(Object.keys(doc.jobs)).toEqual(["dispatch"])
    expect(doc.jobs.dispatch.if).toBe("inputs.target == ''")
    expect(doc.on.workflow_call.inputs.target.required).toBe(true)
    expect(stub.with.target).toBe("workflows")
  })

  it("still takes what every stub passes, so none ends red", () => {
    expect(Object.keys(doc.on.workflow_call.inputs)).toEqual(["target"])
    expect(Object.keys(doc.on.workflow_call.secrets)).toEqual([
      "OPS_GH_TOKEN",
      "TARGET_TOKEN",
    ])
  })
})
