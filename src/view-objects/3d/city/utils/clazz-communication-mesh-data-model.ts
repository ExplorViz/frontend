import AggregatedCommunication from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/aggregated-communication';
import { TypeOfAnalysis } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';

export default class ClazzCommuMeshDataModel {
  communication: AggregatedCommunication;

  id: string;

  name: string;

  originOfData: TypeOfAnalysis = TypeOfAnalysis.Runtime;

  constructor(communication: AggregatedCommunication, id: string) {
    this.communication = communication;

    this.id = id;
    this.name = id;
  }
}
