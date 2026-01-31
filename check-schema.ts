import { typesenseClient } from './typesense-client';

async function checkSchema() {
  try {
    const collection = await typesenseClient.collections('places').retrieve();
    console.log('Current Typesense Collection Schema:');
    console.log(JSON.stringify(collection, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
}

checkSchema();
