import type { LoadedModel, ModelIssue } from "./load-models";
import type { CoreRelationType, ModelRelation } from "./model.schema";

export const EXPECTED_INVERSE_TYPE: Readonly<
	Record<CoreRelationType, CoreRelationType>
> = {
	"one-to-one": "one-to-one",
	"one-to-many": "many-to-one",
	"many-to-one": "one-to-many",
	"many-to-many": "many-to-many",
};

export interface RelationGraphValidationResult {
	errors: ModelIssue[];
	warnings: ModelIssue[];
}

export interface IncomingRelation {
	sourceModel: string;
	relationName: string;
	relation: ModelRelation;
}

export function validateModelRelations(
	models: readonly LoadedModel[],
): RelationGraphValidationResult {
	const errors: ModelIssue[] = [];
	const warnings: ModelIssue[] = [];
	const modelByName = new Map(models.map((model) => [model.name, model]));

	for (const model of models) {
		const relations = model.config.relations;
		if (!relations) continue;

		for (const [relationName, relation] of Object.entries(relations)) {
			const targetModel = modelByName.get(relation.target);
			if (!targetModel) {
				warnings.push({
					code: "UNKNOWN_RELATION_TARGET",
					filePath: model.filePath,
					path: ["relations", relationName, "target"],
					message: `Relation "${model.name}.${relationName}" targets unknown model "${relation.target}".`,
				});
				continue;
			}

			if (relation.inverse === undefined) continue;

			const inverseRel = targetModel.config.relations?.[relation.inverse];
			if (!inverseRel) {
				warnings.push({
					code: "UNKNOWN_RELATION_INVERSE",
					filePath: model.filePath,
					path: ["relations", relationName, "inverse"],
					message: `Relation "${model.name}.${relationName}" references missing inverse "${relation.target}.${relation.inverse}".`,
				});
				continue;
			}

			if (inverseRel.target !== model.name) {
				errors.push({
					code: "INVALID_RELATION_INVERSE",
					filePath: model.filePath,
					path: ["relations", relationName, "inverse"],
					message: `Relation "${model.name}.${relationName}" references inverse "${relation.target}.${relation.inverse}", which targets "${inverseRel.target}" instead of "${model.name}".`,
				});
				continue;
			}

			const expectedType = EXPECTED_INVERSE_TYPE[relation.type];
			if (inverseRel.type !== expectedType) {
				errors.push({
					code: "INVALID_RELATION_INVERSE",
					filePath: model.filePath,
					path: ["relations", relationName, "inverse"],
					message: `Relation "${model.name}.${relationName}" (${relation.type}) is incompatible with inverse "${relation.target}.${relation.inverse}" (${inverseRel.type}); expected "${expectedType}".`,
				});
				continue;
			}

			if (
				inverseRel.inverse !== undefined &&
				inverseRel.inverse !== relationName
			) {
				errors.push({
					code: "INVALID_RELATION_INVERSE",
					filePath: model.filePath,
					path: ["relations", relationName, "inverse"],
					message: `Relation "${model.name}.${relationName}" references inverse "${relation.target}.${relation.inverse}", whose inverse points to "${inverseRel.inverse}" instead of "${relationName}".`,
				});
			}
		}
	}

	return { errors, warnings };
}

export function findIncomingRelations(
	models: readonly LoadedModel[],
	targetName: string,
): IncomingRelation[] {
	const incoming: IncomingRelation[] = [];

	for (const model of models) {
		const relations = model.config.relations;
		if (!relations) continue;

		for (const [relationName, relation] of Object.entries(relations)) {
			if (relation.target === targetName) {
				incoming.push({
					sourceModel: model.name,
					relationName,
					relation,
				});
			}
		}
	}

	return incoming;
}
