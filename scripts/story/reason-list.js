// One refusal list for cards and starts; a thrown check always contributes a reason.
const listText = (role, id, reasons) => (reasons.length < 2 ? reasons[0] : `${reasons.length} things are missing for a ${role} on #${id}:\n${reasons.map((one) => `- ${one}`).join("\n")}`);

function ask(name, gate) {
  try { return [gate()].flat().filter(Boolean); } catch (error) {
    return [`the ${name} gate failed: ${String(error.message).split("\n")[0].slice(0, 160)}`];
  }
}

module.exports = { listText, ask };
