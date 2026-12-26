import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Never runs. Building it once shows the compiler what programs look like. */
public class Usual {
    interface Shape { double area(); }
    record Circle(double radius) implements Shape {
        public double area() { return Math.PI * radius * radius; }
    }
    static abstract class Animal {
        protected final String name;
        Animal(String name) { this.name = name; }
        abstract String sound();
        @Override public String toString() { return name + ": " + sound(); }
    }
    static class Dog extends Animal {
        Dog(String name) { super(name); }
        String sound() { return "woof"; }
    }
    enum Level { LOW, HIGH }
    static class Node<T extends Comparable<T>> {
        T value;
        Node<T> left, right;
        Node(T value) { this.value = value; }
        void add(T other) {
            if (other.compareTo(value) < 0) {
                if (left == null) left = new Node<>(other); else left.add(other);
            } else if (right == null) right = new Node<>(other); else right.add(other);
        }
    }
    static class NotEnough extends Exception {
        NotEnough(String message) { super(message); }
    }

    static long factorial(int n) { return n < 2 ? 1 : n * factorial(n - 1); }

    static int[][] multiply(int[][] a, int[][] b) {
        int[][] result = new int[a.length][b[0].length];
        for (int i = 0; i < a.length; i++)
            for (int j = 0; j < b[0].length; j++)
                for (int k = 0; k < b.length; k++) result[i][j] += a[i][k] * b[k][j];
        return result;
    }

    static String level(Level level) {
        return switch (level) {
            case LOW -> "low";
            case HIGH -> "high";
        };
    }

    public static void main(String[] args) throws IOException, NotEnough {
        Scanner in = new Scanner(System.in);
        BufferedReader reader = new BufferedReader(new InputStreamReader(System.in));
        int n = in.nextInt();
        List<Integer> numbers = new ArrayList<>();
        while (n-- > 0) numbers.add(in.nextInt());
        Collections.sort(numbers, (a, b) -> b - a);
        Map<String, Integer> count = new HashMap<>();
        for (String word : reader.readLine().split(" ")) count.merge(word, 1, Integer::sum);
        Deque<Integer> stack = new ArrayDeque<>(numbers);
        PriorityQueue<int[]> queue = new PriorityQueue<>(Comparator.comparingInt(a -> a[0]));
        queue.add(new int[] {1, 2});
        StringBuilder out = new StringBuilder();
        for (Map.Entry<String, Integer> entry : new TreeMap<>(count).entrySet())
            out.append(entry.getKey()).append(' ').append(entry.getValue()).append('\n');
        try {
            if (stack.isEmpty()) throw new NotEnough("nothing there");
            System.out.println(numbers.get(100) / 0);
        } catch (ArithmeticException | IndexOutOfBoundsException e) {
            System.out.println(e.getMessage());
        } finally {
            in.close();
        }
        Function<Integer, Integer> twice = x -> x * 2;
        System.out.println(numbers.stream().map(twice).filter(x -> x > 2)
            .map(String::valueOf).collect(Collectors.joining(", ")));
        List<Shape> shapes = List.of(new Circle(1.5));
        for (Shape shape : shapes) System.out.printf("%.2f %s%n", shape.area(), new Dog("Rex"));
        Node<Integer> root = new Node<>(5);
        root.add(3);
        char[] letters = "level".toCharArray();
        boolean isSame = true;
        for (int i = 0; i < letters.length / 2; i++) isSame &= letters[i] == letters[letters.length - 1 - i];
        System.out.println(out.toString() + isSame + factorial(10) + level(Level.HIGH)
            + Arrays.deepToString(multiply(new int[][] {{1}}, new int[][] {{2}})));
    }
}
