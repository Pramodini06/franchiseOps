const amount = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const normalized = (value) => String(value || '').trim().toLowerCase();

function getCostForIngredient(ingredient, branchId, purchases, inventory) {
  const inventoryMatch = inventory.find((item) =>
    item.branchId === branchId &&
    normalized(item.name) === normalized(ingredient.ingredientName) &&
    normalized(item.unit) === normalized(ingredient.unit)
  );
  const candidates = purchases
    .filter((purchase) => purchase.branchId === branchId && purchase.status === 'Received')
    .flatMap((purchase) => (purchase.lines || [])
      .filter((line) =>
        normalized(line.itemName) === normalized(ingredient.ingredientName) &&
        normalized(line.unit) === normalized(ingredient.unit)
      )
      .map((line) => ({
        cost: amount(line.unit_cost ?? line.unitCost),
        receivedAt: purchase.received_at || purchase.created_at || ''
      })))
    .filter((line) => line.cost > 0)
    .sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)));
  if (candidates.length) return candidates[0].cost;
  const fallback = amount(inventoryMatch?.unitCost ?? inventoryMatch?.unit_cost ?? inventoryMatch?.cost);
  return fallback > 0 ? fallback : null;
}

export function calculateOrderCogs(order, recipes, purchases, inventory) {
  let cost = 0;
  let missing = 0;
  for (const line of order.lines || []) {
    const recipe = recipes.find((item) =>
      item.branchId === order.branchId && item.menuItemId === line.itemId
    );
    if (!recipe || !recipe.ingredients?.length) {
      missing += 1;
      continue;
    }
    for (const ingredient of recipe.ingredients) {
      const unitCost = getCostForIngredient(ingredient, order.branchId, purchases, inventory);
      if (unitCost === null) {
        missing += 1;
        continue;
      }
      cost += amount(ingredient.quantityPerServing) * amount(line.qty) * unitCost;
    }
  }
  return { cost, missing };
}

// Purchase receipts are inventory assets. Their consumed cost is already in COGS.
export function isInventoryPurchaseExpense(expense) {
  return Boolean(expense.reference_id || expense.referenceId) &&
    /^PO-/i.test(expense.reference_id || expense.referenceId);
}
export function orderNetRevenue(order) {
  return amount(order.subtotal) - amount(order.discount);
}
