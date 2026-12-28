import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useDatabase } from '@/contexts/DatabaseContext';
import { Marker, MarkerImage } from '@/types';

const IMAGE_HEIGHT = 200;

function MarkerImageItem({ uri, onDelete }: { uri: string; onDelete: () => void }) {
  const { width: screenWidth } = useWindowDimensions();
  const [ratio, setRatio] = useState<number | null>(null);

  useEffect(() => {
    Image.getSize(
      uri,
      (w, h) => setRatio(w / h),
      () => setRatio(1)
    );
  }, [uri]);

  const maxWidth = screenWidth - 32;
  let imgWidth = maxWidth;
  let imgHeight = IMAGE_HEIGHT;

  if (ratio) {
    if (IMAGE_HEIGHT * ratio <= maxWidth) {
      imgHeight = IMAGE_HEIGHT;
      imgWidth = IMAGE_HEIGHT * ratio;
    } else {
      imgWidth = maxWidth;
      imgHeight = maxWidth / ratio;
    }
  }

  return (
    <View style={styles.imageItem}>
      <Image
        source={{ uri }}
        style={[styles.image, { width: imgWidth, height: imgHeight }]}
        resizeMode="contain"
      />
      <Pressable style={styles.deleteButton} onPress={onDelete}>
        <Text style={styles.deleteButtonText}>Удалить</Text>
      </Pressable>
    </View>
  );
}

export default function MarkerDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const markerId = Number(id);

  const {
    getMarkerById,
    getMarkerImages,
    addImage,
    deleteImage,
    deleteMarker,
    isLoading: dbLoading,
    error: dbError,
    retryInit,
  } = useDatabase();

  const [marker, setMarker] = useState<Marker | null>(null);
  const [images, setImages] = useState<MarkerImage[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [screenError, setScreenError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (isNaN(markerId)) {
      setMarker(null);
      setImages([]);
      setScreenError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setScreenError(null);

    try {
      const foundMarker = await getMarkerById(markerId);
      if (!foundMarker) {
        setMarker(null);
        setImages([]);
        return;
      }

      const markerImages = await getMarkerImages(markerId);
      setMarker(foundMarker);
      setImages(markerImages);
    } catch (err) {
      console.error('[MarkerDetails] Ошибка загрузки данных:', err);
      setScreenError('Не удалось загрузить данные маркера');
    } finally {
      setLoading(false);
    }
  }, [markerId, getMarkerById, getMarkerImages]);

  useEffect(() => {
    if (!dbLoading && !dbError) {
      loadData();
    }
  }, [dbLoading, dbError, loadData]);

  const pickImage = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        Alert.alert('Нет доступа', 'Разрешите доступ к галерее в настройках устройства');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      await addImage(markerId, result.assets[0].uri);
      await loadData();
    } catch (err) {
      console.error('ImagePicker or DB addImage error:', err);
      Alert.alert('Ошибка', 'Не удалось добавить изображение');
    }
  };

  const handleDeleteImage = async (imageId: number) => {
    try {
      await deleteImage(imageId);
      await loadData();
    } catch (err) {
      console.error('[MarkerDetails] Ошибка удаления изображения:', err);
      Alert.alert('Ошибка', 'Не удалось удалить изображение');
    }
  };

  const handleDeleteMarker = () => {
    Alert.alert(
      'Удалить маркер?',
      'Маркер и все привязанные к нему изображения будут удалены.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteMarker(markerId);
              router.back();
            } catch (err) {
              console.error('[MarkerDetails] Ошибка удаления маркера:', err);
              Alert.alert('Ошибка', 'Не удалось удалить маркер');
            }
          },
        },
      ]
    );
  };

  if (dbError) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Ошибка БД: {dbError.message}</Text>
        <Pressable style={styles.backButton} onPress={retryInit}>
          <Text style={styles.backButtonText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

  if (dbLoading || loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1976d2" />
        <Text style={styles.statusText}>Загрузка...</Text>
      </View>
    );
  }

  if (screenError) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>{screenError}</Text>
        <Pressable style={styles.backButton} onPress={loadData}>
          <Text style={styles.backButtonText}>Повторить</Text>
        </Pressable>
      </View>
    );
  }

    if (!marker) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Маркер не найден</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Маркер ID: {marker.id}</Text>
      <Text style={styles.coords}>Широта: {marker.latitude.toFixed(6)}</Text>
      <Text style={styles.coords}>Долгота: {marker.longitude.toFixed(6)}</Text>

      <Pressable style={styles.addButton} onPress={pickImage}>
        <Text style={styles.addButtonText}>Добавить изображение</Text>
      </Pressable>

      <Pressable style={styles.deleteMarkerButton} onPress={handleDeleteMarker}>
        <Text style={styles.deleteMarkerButtonText}>Удалить маркер</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Изображения ({images.length})</Text>

      <FlatList
        data={images}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <MarkerImageItem uri={item.uri} onDelete={() => handleDeleteImage(item.id)} />
        )}
        ListEmptyComponent={<Text style={styles.emptyText}>Изображений пока нет</Text>}
        style={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  statusText: {
    marginTop: 12,
    fontSize: 16,
    color: '#000',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
  },
  coords: {
    fontSize: 16,
    color: '#000',
    marginBottom: 4,
  },
  addButton: {
    backgroundColor: '#1976d2',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  deleteMarkerButton: {
    backgroundColor: '#d32f2f',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  deleteMarkerButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    marginTop: 16,
    marginBottom: 8,
  },
  list: {
    flex: 1,
  },
  imageItem: {
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  image: {
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  deleteButton: {
    marginTop: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#d32f2f',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  deleteButtonText: {
    color: '#fff',
    fontWeight: '500',
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
  },
  errorText: {
    fontSize: 18,
    color: '#000',
    marginBottom: 12,
  },
  backButton: {
    backgroundColor: '#1976d2',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  backButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});